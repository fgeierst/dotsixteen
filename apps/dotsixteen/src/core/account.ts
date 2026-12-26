// Signing in to an account on AT Protocol, the one people have with Bluesky for example, and keeping the dots
// there: when to sync, and what to say about it. How is in sync.ts. Loaded when someone is signed in, or wants
// to. What it needs of the app is passed in: importing it would split the app bundle.
import { configureOAuth, createAuthorizationUrl, deleteStoredSession, finalizeAuthorization, getStoredSession, listStoredSessions, OAuthUserAgent, signOut, TokenRefreshError } from '@atcute/oauth-browser-client'
import { AtError, linkOf, resolve, type Account } from './at'
import type { App } from './commands'
import type { Account as Saved } from './dots'
import { element, style, text } from './element'
import css from './account.css?inline'
import { shareAll, sharesAll } from './sharing'
import { SCOPE, SITE } from './site'
import { Changed, createSync, dropDots } from './sync'

/** The dot to come back to after signing in. */
const PENDING = 'signing-in'
/** A pause in editing this long puts the edits into the account. Servers count writes, and everyone gets to see each. */
const PAUSE = 5000
/** Coming back to the page looks for what other devices did, but not more often than this. */
const LOOK_AGAIN = 30_000

const LOCAL = location.hostname === '127.0.0.1'
const redirect = `${LOCAL ? location.origin : SITE}/`
configureOAuth({
  metadata: {
    // A local address has no metadata to offer, so the rules let it say all in its name.
    client_id: LOCAL ? `http://localhost?${new URLSearchParams({ redirect_uri: redirect, scope: SCOPE })}` : `${SITE}/client-metadata.json`,
    redirect_uri: redirect,
  },
  identityResolver: { resolve },
})

/** What to tell people, in place of what the programs tell each other. */
class Problem extends Error {}

const explain = (error: unknown) => {
  if (error instanceof Problem) return error.message
  // Fetch says this for everything from no network to a wrong address, and AbortSignal the other.
  if (error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')) return navigator.onLine ? 'The server cannot be reached. Try again later.' : 'You are offline.'
  return error instanceof Error ? error.message : String(error)
}

/** Comes back from the server of the account. `id` and `link` are the dot from before; `problem` is empty if all went well. */
export async function finishLogin(params: URLSearchParams): Promise<{ id: string | null; link: string; problem: string }> {
  // The code in the address works once, but need not stay in the history either way.
  history.replaceState(history.state, '', location.pathname)
  let id: string | null = null
  let link = ''
  let share = false
  try {
    ;({ id, link, share } = JSON.parse(sessionStorage.getItem(PENDING) ?? '{"id":null,"link":""}'))
    sessionStorage.removeItem(PENDING)
  } catch {} // Blocked. The dot is still in the recent ones.
  try {
    const { session } = await finalizeAuthorization(params)
    const did = session.info.sub
    // One account at a time.
    for (const other of listStoredSessions()) if (other !== did) await signOut(other).catch(() => {})
    const handle = await resolve(did).then((a) => a.handle, () => did)
    const before = localStorage.getItem('account')
    if (before) localStorage.setItem('account-before', JSON.parse(before).did)
    localStorage.setItem('account', JSON.stringify({ did, handle } satisfies Saved))
    // Only now: a login that fails changes nothing.
    // Of what was chosen for links nothing is left: they go to a few, a record goes to everyone.
    const isSame = before && JSON.parse(before).did === did
    if (!isSame || share !== sharesAll()) shareAll(share, share || !!isSame)
    return { id, link, problem: '' }
  } catch (error) {
    return { id, link, problem: params.get('error') === 'access_denied' ? 'You did not log in.' : `Logging in failed. ${explain(error)}` }
  }
}

const NOT_CHANGED = 'Not changed: the browser does not allow storage.'
const SIGNED_OUT = 'Your login has ended. Log in again to go on syncing.'

const agentOf = () => {
  const [did] = listStoredSessions()
  const session = did && getStoredSession(did)
  return session ? new OAuthUserAgent(session) : undefined
}

async function call(agent: OAuthUserAgent, method: string, input: object): Promise<Record<string, unknown>> {
  let response: Response
  try {
    response = await agent.handle(`/xrpc/com.atproto.repo.${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) })
  } catch (error) {
    if (!(error instanceof TokenRefreshError)) throw error
    response = new Response(null, { status: 401 })
  }
  if (response.status === 401) {
    deleteStoredSession(agent.sub)
    throw new Problem(SIGNED_OUT)
  }
  const data = await response.json().catch(() => ({}))
  if (response.ok) return data
  if (data.error === 'InvalidSwap') throw new Changed()
  throw new Error(data.message || data.error || `The server answered with ${response.status}`)
}

/** Its dots stay here, for the next login. */
const markOut = (app: App) => {
  const saved = app.savedAccount()
  if (saved) localStorage.setItem('account', JSON.stringify({ ...saved, out: true }))
}

const open = (app: App) => {
  const agent = agentOf()
  if (!agent) throw new Problem(SIGNED_OUT)
  return createSync(app, { did: agent.sub, pds: agent.session.info.aud, call: (method, input) => call(agent, method, input) })
}

/** One tab at a time, and one thing after the other. */
const alone = <T>(work: () => Promise<T>): Promise<T> => navigator.locks.request('sync', work) as Promise<T>

let timer = 0
let looked = 0
/** The bar shows our problem. */
let complained = false

const tell = (app: App, message: string) => {
  if (app.syncing === message) return
  app.syncing = message
  dispatchEvent(new Event('sync'))
}

/** `look`: also takes in what other devices did. Resolves with what went wrong, or nothing. */
async function sync(app: App, look: boolean): Promise<string> {
  clearTimeout(timer)
  timer = 0
  let problem = ''
  try {
    if (look) tell(app, 'Syncing…')
    await app.session.saveAll()
    const { reload, large } = await alone(async () => {
      const { pull, pushAll, removeHistory } = open(app)
      let reload = look && await pull()
      const large = await pushAll().catch(async (error) => {
        if (!(error instanceof Changed)) throw error
        // Something else was there first. Looking at it settles which one is newer.
        reload = await pull() || reload
        return pushAll()
      })
      await removeHistory()
      return { reload, large }
    })
    if (look) looked = Date.now()
    if (large) problem = 'A dot is too large for your account. It is only in this browser.'
    if (reload) return again(app), ''
  } catch (error) {
    if (error instanceof Changed) {
      problem = 'A dot is being edited somewhere else. Trying again soon.'
      timer = window.setTimeout(sync, PAUSE, app, true)
    } else problem = explain(error)
    if (!agentOf()) markOut(app)
  }
  // Once, and not after every pause in typing.
  if (!problem) {
    if (complained) app.session.refresh()
    complained = false
  } else if (!complained && navigator.onLine) { // Offline is no problem: the dots are here, and `online` makes up for it.
    app.session.report(`Not synced: ${problem}`)
    complained = true
  }
  tell(app, problem && `Not synced: ${problem}`)
  dispatchEvent(new Event('synced'))
  return problem
}

/** This page's dot is a newer one now. */
function again({ currentDot, dotUrl, session }: App) {
  const url = dotUrl(currentDot())
  if (!url || session.unsaved()) return
  history.replaceState({ id: currentDot() }, '', url)
  // On leaving, the session saves the steps of the text before. These came with the new one.
  const key = `undo:${currentDot()}`
  const steps = localStorage.getItem(key)
  const keep = () => {
    try {
      if (steps) localStorage.setItem(key, steps)
    } catch {} // Full. The dot is there.
  }
  addEventListener('pagehide', keep)
  addEventListener('visibilitychange', keep)
  location.reload()
}

let started = false
/** Syncs now, and from here on. Once: after a login this is asked for at once, and again a second after the start. */
export function start(app: App) {
  if (started) return
  started = true
  const isOn = () => !!app.isSignedIn()
  addEventListener('dots', () => {
    if (!isOn()) return
    clearTimeout(timer)
    timer = window.setTimeout(sync, PAUSE, app, false)
  })
  addEventListener('visibilitychange', () => {
    if (!isOn()) return
    // If it does not get through, the next page does it.
    if (document.hidden) timer && void sync(app, false)
    else if (Date.now() - looked > LOOK_AGAIN) void sync(app, true)
  })
  addEventListener('online', () => isOn() && void sync(app, true))
  addEventListener('storage', ({ key, newValue }) => key === 'taken' && newValue?.startsWith(`${app.currentDot()} `) && again(app))
  const before = localStorage.getItem('account-before')
  if (before && before !== app.savedAccount()?.did) dropDots(app, before)
  localStorage.removeItem('account-before')
  return sync(app, true)
}

/** A short link to the dot of this page, once the account has it as it is now. */
export async function linkTo(app: App): Promise<string | undefined> {
  const uri = await alone(() => open(app).push(app.currentDot()))
  return uri && app.atLink(linkOf(uri))
}

async function signIn({ session, currentDot }: App, handle: string, share: boolean) {
  if (!LOCAL && location.origin !== SITE) throw new Problem(`Logging in only works at ${SITE}`)
  const identifier = handle.trim().replace(/^@/, '')
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(identifier)) throw new Problem('Enter your whole handle, such as you.bsky.social.')
  // This page is left, and comes back with what the browser has kept.
  if (!(await session.saveAll())) throw new Problem('This dot is too large to be kept, so it would be lost while you log in.')
  let target: Account
  try {
    target = await resolve(identifier)
  } catch (error) {
    throw error instanceof AtError && error.status < 500 ? new Problem('There is no account with this handle.') : error
  }
  const url = await createAuthorizationUrl({ target: { type: 'account', identifier: target.did }, scope: SCOPE })
  if (!/^https?:$/.test(url.protocol)) throw new Problem('The server of this account is not secure.')
  sessionStorage.setItem(PENDING, JSON.stringify({ id: currentDot(), link: location.hash, share }))
  location.assign(url)
}

async function leave(app: App) {
  const saved = app.savedAccount()
  const problem = await sync(app, false)
  await alone(async () => {
    if (saved) dropDots(app, saved.did)
    localStorage.removeItem('account')
    shareAll(false, false)
  })
  // Forgotten here either way, even if the server does not hear of it.
  await agentOf()?.signOut().catch(() => {})
  // On to a new dot: this one may have left with the others.
  if (!problem) return location.assign('./')
  complained = false
  tell(app, '')
  return `Logged out. Dots with edits that are not in your account yet stay in this browser. ${problem}`
}

let dialog: HTMLDialogElement | undefined

/** The login, or the account if someone is signed in. */
export function openAccount(app: App, note = '') {
  if (!dialog) {
    style(css)
    dialog = element('dialog', { id: 'account' })
    dialog.setAttribute('closedby', 'any')
    dialog.setAttribute('aria-labelledby', 'account-title')
    document.querySelector('main')!.before(dialog)
  }
  const box = dialog
  const title = element('h1', { id: 'account-title' })
  const status = element('p', { className: 'news', role: 'status' })
  const body = element('div')
  const say = (message: string, problem = false) => {
    status.textContent = message
    status.classList.toggle('problem', problem)
  }
  const button = (label: string, run: () => unknown, className = 'plain') => {
    const el = element('button', { type: 'button', className }, label)
    el.addEventListener('click', run)
    return el
  }
  /** One thing at a time. The focus stays on its button, so this does not disable it. */
  let busy = false
  const during = async (message: string, work: () => Promise<unknown>) => {
    if (busy) return
    busy = true
    say(message)
    try {
      await work()
    } catch (error) {
      say(explain(error), true)
    }
    busy = false
  }

  /** Whether the replays of all dots are shared. If not, each can still be. */
  const createChoice = (on: boolean) => {
    const box = element('input', { type: 'checkbox', checked: on })
    box.setAttribute('aria-describedby', 'account-replays')
    const el = element('div', { className: 'replays' }, element('label', {}, box, 'Share replays of all dots'),
      element('div', { id: 'account-replays' },
        element('p', {}, 'Everyone can then watch how you made your dots, and see what you deleted, such as a password that you pasted by mistake.'),
        element('p', {}, 'If this is off, you can still share the replay of a single dot, when you copy its link.')))
    return { box, el }
  }

  const showLogin = () => {
    title.textContent = 'Log in with AT Protocol'
    const field = element('input', { id: 'account-handle', name: 'handle', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, required: true, placeholder: 'you.bsky.social', value: app.savedAccount()?.handle ?? '' })
    // After a login that has ended it is as it was.
    const { box, el: choice } = createChoice(!!app.savedAccount() && sharesAll())
    const form = element('form', {}, element('label', { htmlFor: field.id }, 'Your handle'), field, choice, element('button', { className: 'key ink' }, 'Log in'))
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      void during('Looking for your account…', async () => {
        await signIn(app, field.value, box.checked)
        say('Going to the server of your account…')
      }).then(() => status.classList.contains('problem') && field.focus())
    })
    const count = app.recentDots().filter(({ id }) => app.loadSource(id)?.time === undefined).length
    body.replaceChildren(
      element('p', {}, 'Keeps your dots in your own account, such as the one you have with Bluesky. You find them there on every device.'),
      element('p', {}, element('strong', {}, 'All your dots become public'), text(`${count ? `, also ${count === 1 ? 'the one' : `the ${count}`} in this browser` : ''}. Every edit does too, a few seconds later. Others may keep copies, even after you delete a dot.`)),
      form,
    )
  }

  const showAccount = () => {
    const { box, el: choice } = createChoice(sharesAll())
    box.addEventListener('change', () => {
      if (shareAll(box.checked)) return say(box.checked ? 'The replays of all dots are shared.' : 'All replays are taken out of your account.')
      box.checked = !box.checked
      say(NOT_CHANGED, true)
    })
    title.textContent = 'Your account'
    body.replaceChildren(
      element('p', {}, text('Logged in as '), element('strong', {}, `@${app.savedAccount()!.handle}`)),
      element('p', {}, 'Your dots are in this account, and everyone can read them. Deleting a dot here deletes it there.'),
      choice,
      element('p', {}, 'Logging out takes them out of this browser. They stay in the account.'),
      button('Log out', () => during('Logging out…', async () => {
        const problem = await leave(app)
        if (!problem) return
        show()
        say(problem, true)
      }), 'key ink'),
    )
  }

  const show = () => {
    // What was pressed goes away with the rest.
    const inside = body.contains(document.activeElement)
    if (app.isSignedIn()) showAccount()
    else showLogin()
    if (inside) body.querySelector<HTMLElement>('input, .key')!.focus()
  }

  box.replaceChildren(title, body, status, button('Close', () => box.close()))
  if (!('closedBy' in HTMLDialogElement.prototype)) box.onclick = ({ target, offsetX, offsetY }) => {
    if (target === box && (offsetX < 0 || offsetY < 0 || offsetX > box.offsetWidth || offsetY > box.offsetHeight)) box.close()
  }
  show()
  if (!box.open) box.showModal()
  body.querySelector<HTMLElement>('input, .key')!.focus()
  if (note || app.syncing) say(note || app.syncing, !!note)
}
