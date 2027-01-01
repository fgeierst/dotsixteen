// Signing in to an account on AT Protocol, the one people have with Bluesky for example, and keeping public dots
// there: when to sync, and what to say about it. How is in sync.ts. Loaded when someone is signed in, or wants to.
import { configureOAuth, createAuthorizationUrl, deleteStoredSession, finalizeAuthorization, getStoredSession, listStoredSessions, OAuthUserAgent, signOut, TokenRefreshError } from '@atcute/oauth-browser-client'
import { AtError, linkOf, resolve, type Account } from './at'
import type { App } from './commands'
import { dotUrl, isPublicDot, isSignedIn, loadSource, read, recentDots, savedAccount, saveSource, type Account as Saved, type Source } from './dots'
import { closeOutside, element, style, surface, text } from './element'
import css from './account.css?inline'
import { COLLECTION, SCOPE, SITE } from './site'
import { Changed, createSync, dropDots, TooLarge } from './sync'
import { atLink, currentDot, showAt, showLocal } from './store'

/** The dot to come back to after signing in, and whether it should be made public right away. */
const PENDING = 'signing-in'
/** A pause in editing this long puts the edits into the account. Servers count writes, and everyone gets to see each. */
const PAUSE = 5000
/** Coming back to the page looks for what other devices did, but not more often than this. */
const LOOK_AGAIN = 30_000

const LOCAL = location.hostname === '127.0.0.1'
const site = import.meta.env.VITE_SITE || SITE
const redirect = `${LOCAL ? location.origin : site}/`
configureOAuth({
  metadata: {
    // A local address has no metadata to offer, so the rules let it say all in its name.
    client_id: LOCAL ? `http://localhost?${new URLSearchParams({ redirect_uri: redirect, scope: SCOPE })}` : `${site}/client-metadata.json`,
    redirect_uri: redirect,
  },
  identityResolver: { resolve },
})

/** What to tell people, in place of what the programs tell each other. */
class Problem extends Error {}

/** No answer from a server. Fetch says the first for everything from no network to a wrong address, and AbortSignal the other. */
const isUnreached = (error: unknown) => !navigator.onLine || error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')

const explain = (error: unknown) => {
  if (error instanceof Problem) return error.message
  if (error instanceof TooLarge) return 'This dot is too large for AT Protocol (1 MB max). It stays in this browser.'
  if (isUnreached(error)) return navigator.onLine ? 'The server cannot be reached. Try again later.' : 'You are offline.'
  return error instanceof Error ? error.message : String(error)
}

/** Marks a dot as public in the signed-in account, or removes it while keeping the local copy. */
function setPublicDot(id: string, on: boolean): boolean {
  const did = savedAccount()?.did
  if (!did) return false
  try {
    const source = loadSource(id)
    const own = !!source && !source.fork && source.uri.startsWith(`at://${did}/`)
    if (on) {
      if (own) return true
      if (!localStorage.getItem(`dot:${id}`)) return false
      const uri = `at://${did}/${COLLECTION}/${id}`
      const { [uri]: _, ...rest } = read<Record<string, number>>('gone') ?? {}
      localStorage.setItem('gone', JSON.stringify(rest))
      if (source?.cid) localStorage.setItem(`fork:${id}`, JSON.stringify({ uri: source.uri, cid: source.cid }))
      localStorage.setItem(`at:${id}`, JSON.stringify({ uri, cid: '', time: 0 } satisfies Source))
      dispatchEvent(new Event('dots'))
      return true
    }
    if (!own) return true
    if (source.cid) localStorage.setItem('gone', JSON.stringify({ ...read('gone'), [source.uri]: Date.now() }))
    localStorage.removeItem(`at:${id}`)
    dispatchEvent(new Event('dots'))
    return true
  } catch {
    return false
  }
}

/** Comes back from the server of the account, to the dot from before. Returns what went wrong: nothing, if all went well. */
export async function finishLogin(params: URLSearchParams): Promise<string> {
  // The code in the address works once, but need not stay in the history either way.
  history.replaceState(history.state, '', location.pathname)
  let id: string | null = null
  let link = ''
  let publish = false
  try {
    ;({ id, link, publish } = JSON.parse(sessionStorage.getItem(PENDING) ?? '{"id":null,"link":""}'))
    sessionStorage.removeItem(PENDING)
  } catch {} // Blocked. The dot is still in the recent ones.
  history.replaceState(id && { id }, '', location.pathname + link)
  try {
    const { session } = await finalizeAuthorization(params)
    const did = session.info.sub
    // One account at a time.
    for (const other of listStoredSessions()) if (other !== did) await signOut(other).catch(() => {})
    const handle = await resolve(did).then((a) => a.handle, () => did)
    const before = localStorage.getItem('account')
    if (before) localStorage.setItem('account-before', JSON.parse(before).did)
    localStorage.setItem('account', JSON.stringify({ did, handle } satisfies Saved))
    // If the user logged in by flipping a dot to Public, mark only that dot as public now.
    if (publish && id) setPublicDot(id, true)
    return ''
  } catch (error) {
    return params.get('error') === 'access_denied' ? 'You did not log in.' : `Logging in failed. ${explain(error)}`
  }
}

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

const MOVED = 'Your account has moved to another server. Log in again to go on syncing.'

/** A login only counts for the server it was made at. If the account has left that one, it ends. */
async function endIfMoved(): Promise<boolean> {
  const info = agentOf()?.session.info
  const pds = info && await resolve(info.sub).then((a) => a.pds, () => undefined) // Nobody to ask now. The next time will do.
  if (!pds || pds === new URL(info.aud).origin) return false
  deleteStoredSession(info.sub)
  return true
}

/** Its dots stay here, for the next login. */
const markOut = () => {
  const saved = savedAccount()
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
      const { pull, pushAll } = open(app)
      let reload = look && await pull()
      const large = await pushAll().catch(async (error) => {
        if (!(error instanceof Changed)) throw error
        // Something else was there first. Looking at it settles which one is newer.
        reload = await pull() || reload
        return pushAll()
      })
      return { reload, large }
    })
    if (look) looked = Date.now()
    if (large) problem = 'A dot is too large for your account. It stays in this browser.'
    if (reload) return again(app), ''
  } catch (error) {
    if (error instanceof Changed) {
      problem = 'A dot is being edited somewhere else. Trying again soon.'
      timer = window.setTimeout(sync, PAUSE, app, true)
    } else problem = await endIfMoved() ? MOVED : explain(error)
    if (!agentOf()) markOut()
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
function again({ session }: App) {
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
  addEventListener('dots', () => {
    if (!isSignedIn()) return
    clearTimeout(timer)
    timer = window.setTimeout(sync, PAUSE, app, false)
  })
  addEventListener('visibilitychange', () => {
    if (!isSignedIn()) return
    // If it does not get through, the next page does it.
    if (document.hidden) timer && void sync(app, false)
    else if (Date.now() - looked > LOOK_AGAIN) void sync(app, true)
  })
  addEventListener('online', () => isSignedIn() && void sync(app, true))
  addEventListener('storage', ({ key, newValue }) => key === 'taken' && newValue?.startsWith(`${currentDot()} `) && again(app))
  const before = localStorage.getItem('account-before')
  if (before && before !== savedAccount()?.did) dropDots(before)
  localStorage.removeItem('account-before')
  return sync(app, true)
}

/** A short link to the dot of this page, if it is public and the account has it as it is now. */
export async function linkTo(app: App): Promise<string | undefined> {
  if (!isPublicDot(currentDot())) return undefined
  const uri = await alone(() => open(app).push(currentDot()))
  if (uri) showAt(uri)
  return uri && atLink(linkOf(uri))
}

/**
 * Makes the current dot public on AT Protocol and pushes it right away.
 * Returns the short link if pushed, or `undefined` if it waits for a connection.
 * Throws if it is too large, or the server refuses it. Then the dot is as before.
 */
export async function publishCurrent(app: App): Promise<string | undefined> {
  if (!(await app.session.saveAll()) || !(await app.session.save(true))) throw new Problem('This dot is too large to be saved.')
  if (!setPublicDot(currentDot(), true)) throw new Problem('Not changed: the browser does not allow storage.')
  app.setPublic(true, true)
  const did = savedAccount()?.did
  if (did) showAt(`at://${did}/${COLLECTION}/${currentDot()}`)
  const id = currentDot()
  // Taken back before others get their turn: a sync that waits would push it after all.
  const uri = await alone(() => open(app).push(id).catch((error) => {
    if (isUnreached(error) || error instanceof Changed) throw error
    const source = loadSource(id)
    setPublicDot(id, false)
    // It may be there in spite of the error. Then the next sync deletes it.
    if (source && !(error instanceof TooLarge)) localStorage.setItem('gone', JSON.stringify({ ...read('gone'), [source.uri]: Date.now() }))
    app.setPublic(false)
    showLocal()
    throw new Problem(explain(error))
  })).catch((error) => {
    if (!agentOf()) markOut()
    if (error instanceof Problem) throw error
    // It stays public. The next sync makes up for it, also if there still is an older one.
    if (isUnreached(error)) tell(app, `Not synced: ${explain(error)}`)
  })
  if (!uri) return undefined
  showAt(uri)
  dispatchEvent(new Event('synced'))
  return atLink(linkOf(uri))
}

/**
 * Removes the current dot from AT Protocol while keeping its code and undo history in this browser.
 * That is done here at once. `refused` resolves with what the server has against it, and then the dot is public again.
 */
export function unpublishCurrent(app: App): { refused: Promise<string> } {
  const id = currentDot()
  const source = loadSource(id)
  if (!setPublicDot(id, false)) throw new Problem('Not changed: the browser does not allow storage.')
  app.setPublic(false, !matchMedia('(prefers-reduced-motion)').matches) // Otherwise it goes only after a moment.
  showLocal()
  const refused = alone(async () => {
    try {
      await open(app).pushDeletions()
    } catch (error) {
      const { [source?.uri ?? '']: waiting, ...rest } = read<Record<string, number>>('gone') ?? {}
      if (waiting && !isUnreached(error) && !(error instanceof Changed)) {
        localStorage.setItem('gone', JSON.stringify(rest))
        saveSource(id, source)
        app.setPublic(true)
        showAt(source!.uri)
        if (!agentOf()) markOut()
        return explain(error)
      }
    }
    void sync(app, false) // For the rest. It also tells if there is no connection.
    return ''
  })
  return { refused }
}

async function signIn({ session }: App, handle: string, publish: boolean) {
  if (!LOCAL && location.origin !== site) throw new Problem(`Logging in only works at ${site}`)
  const identifier = handle.trim().replace(/^@/, '')
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(identifier)) throw new Problem('Enter your whole handle, such as you.bsky.social.')
  // This page is left, and comes back with what the browser has kept.
  if (!(await session.saveAll()) || (publish && !(await session.save(true)))) throw new Problem('This dot is too large to be kept, so it would be lost while you log in.')
  let target: Account
  try {
    target = await resolve(identifier)
  } catch (error) {
    throw error instanceof AtError && error.status < 500 ? new Problem('There is no account with this handle.') : error
  }
  const url = await createAuthorizationUrl({ target: { type: 'account', identifier: target.did }, scope: SCOPE })
  if (!/^https?:$/.test(url.protocol)) throw new Problem('The server of this account is not secure.')
  sessionStorage.setItem(PENDING, JSON.stringify({ id: currentDot(), link: location.hash, publish }))
  location.assign(url)
}

async function leave(app: App) {
  const saved = savedAccount()
  const problem = await sync(app, false)
  await alone(async () => {
    if (saved) dropDots(saved.did)
    localStorage.removeItem('account')
  })
  // Forgotten here either way, even if the server does not hear of it.
  await agentOf()?.signOut().catch(() => {})
  // On to a new dot: this one may have left with the public ones.
  if (!problem) return location.assign('./')
  complained = false
  tell(app, '')
  return `Logged out. Dots with edits that are not in your account yet stay in this browser. ${problem}`
}

let dialog: HTMLDialogElement | undefined

/** The login, or the account if someone is signed in. `publish`: make the current dot public right after login. */
export function openAccount(app: App, note = '', publish = false) {
  if (!dialog) {
    style(css)
    dialog = element('dialog', { id: 'account' })
    closeOutside(dialog)
    surface(dialog)
    dialog.setAttribute('aria-labelledby', 'account-title')
    document.querySelector('main')!.before(dialog)
  }
  const box = dialog
  const title = element('h1', { id: 'account-title' })
  const status = element('p', { id: 'account-news', className: 'news', role: 'status' })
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

  const showLogin = () => {
    title.textContent = 'Log in with AT Protocol'
    const field = element('input', { id: 'account-handle', name: 'handle', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, required: true, placeholder: 'you.bsky.social', value: savedAccount()?.handle ?? '' })
    field.setAttribute('aria-describedby', status.id)
    const form = element('form', {}, element('label', { htmlFor: field.id }, 'Your handle'), field, element('button', { className: 'key ink' }, 'Log in'))
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      void during('Looking for your account…', async () => {
        await signIn(app, field.value, publish)
        say('Going to the server of your account…')
      }).then(() => {
        const wrong = status.classList.contains('problem')
        field.ariaInvalid = wrong ? 'true' : null
        if (wrong) field.focus()
      })
    })
    body.replaceChildren(
      element('p', {}, publish
        ? 'Log in to make this dot public on AT Protocol, with a short link and its replay. Your other dots stay in this browser.'
        : 'Keeps your public dots in your own account, such as the one you have with Bluesky. Dots stay in this browser until you switch one to Public.'),
      element('p', {}, 'Public dots and their edit history can be read by everyone. Others may keep copies even after you remove one.'),
      form,
    )
  }

  const showAccount = () => {
    const localCount = recentDots().filter(({ id }) => !isPublicDot(id)).length
    title.textContent = 'Your account'
    body.replaceChildren(
      element('p', {}, text('Logged in as '), element('strong', {}, `@${savedAccount()!.handle}`)),
      element('p', {}, 'Public dots are stored in this account with their replay and sync across your devices. Browser-only dots stay on this device.'),
      element('p', {}, localCount
        ? `Logging out takes public dots out of this browser. Your ${localCount === 1 ? '1 browser-only dot stays' : `${localCount} browser-only dots stay`} here.`
        : 'Logging out takes public dots out of this browser. They stay in your account.'),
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
    if (isSignedIn()) showAccount()
    else showLogin()
    if (inside) body.querySelector<HTMLElement>('input, .key')!.focus()
  }

  box.replaceChildren(title, body, status, button('Close', () => box.close()))
  show()
  if (!box.open) box.showModal()
  body.querySelector<HTMLElement>('input, .key')!.focus()
  if (note || app.syncing) say(note || app.syncing, !!note)
}
