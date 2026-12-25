// Publishes a dot into its author's own account on AT Protocol, the one they have with Bluesky for example.
// Only when asked, never by itself: everyone can read it. Loaded when first used, so what it
// needs of the app is passed in: importing it would split the app bundle.
import { configureOAuth, createAuthorizationUrl, deleteStoredSession, finalizeAuthorization, getStoredSession, listStoredSessions, OAuthUserAgent, signOut, TokenRefreshError } from '@atcute/oauth-browser-client'
import { AtError, getRecord, linkOf, resolve, toRecord, uriOf, type Account, type DotRecord } from './at'
import type { App } from './commands'
import type { Source } from './dots'
import { element, style, text } from './element'
import css from './publish.css?inline'
import { COLLECTION, SCOPE, SITE } from './site'

/** Servers take records of up to 1 MB. */
const MAX_RECORD = 1_000_000
/** The dot to come back to after signing in. */
const PENDING = 'publishing'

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
  if (error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')) return 'The server cannot be reached. Try again later.'
  return error instanceof Error ? error.message : String(error)
}

/** Comes back from the server of the account. `id` is the dot from before; `problem` is empty if all went well. */
export async function finishLogin(params: URLSearchParams): Promise<{ id: string | null; problem: string }> {
  // The code in the address works once, but need not stay in the history either way.
  history.replaceState(history.state, '', location.pathname)
  let id: string | null = null
  try {
    id = sessionStorage.getItem(PENDING)
    sessionStorage.removeItem(PENDING)
  } catch {} // Blocked. The dot is still in the recent ones.
  try {
    const { session } = await finalizeAuthorization(params)
    // One account at a time.
    for (const did of listStoredSessions()) if (did !== session.info.sub) await signOut(did).catch(() => {})
    return { id, problem: '' }
  } catch (error) {
    return { id, problem: params.get('error') === 'access_denied' ? 'You did not sign in.' : `Signing in failed. ${explain(error)}` }
  }
}

const account = () => {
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
    throw new Problem('You have been signed out. Sign in again.')
  }
  const data = await response.json().catch(() => ({}))
  if (response.ok) return data
  if (data.error === 'InvalidSwap') throw new Problem(CHANGED)
  throw new Error(data.message || data.error || `The server answered with ${response.status}`)
}

const CHANGED = 'It was changed from somewhere else in the meantime. Fork this dot to publish it as a new one.'

/** The record of this dot in this account. Nothing, if it is a copy, or was made from what someone else has published. */
const own = (agent: OAuthUserAgent, source?: Source) => (source && !source.fork && source.uri.startsWith(uriOf(agent.sub, '')) ? source : undefined)
const keyOf = ({ uri }: Source) => uri.slice(uri.lastIndexOf('/') + 1)

async function publish({ session, currentSource, setSource }: App, agent: OAuthUserAgent): Promise<string> {
  if (!(await session.keep())) throw new Problem('This dot is too large.')
  const source = currentSource()
  const mine = own(agent, source)
  const record = toRecord(session.dot, new Date().toISOString())
  const { sub: repo } = agent
  /** What is there now. Nothing, if it was taken down elsewhere: then this makes a new one. */
  const old = mine && await getRecord(agent.session.info.aud, repo, keyOf(mine)).catch((error) => {
    if (error instanceof AtError && error.code === 'RecordNotFound') return
    throw error
  })
  if (mine && old && old.cid !== mine.cid) throw new Problem(CHANGED)
  if (old) {
    const { createdAt, forkedFrom } = old.value as DotRecord
    Object.assign(record, { createdAt }, forkedFrom && { forkedFrom })
  } else if (source && !mine) record.forkedFrom = { uri: source.uri, cid: source.cid }
  if (new TextEncoder().encode(JSON.stringify(record)).length > MAX_RECORD) throw new Problem('This dot is too large to publish. Share it with Copy link instead.')

  const { uri, cid } = old && mine
    ? await call(agent, 'putRecord', { repo, collection: COLLECTION, rkey: keyOf(mine), record, swapRecord: mine.cid })
    : await call(agent, 'createRecord', { repo, collection: COLLECTION, record })
  setSource({ uri: String(uri), cid: String(cid) })
  return linkOf(String(uri))
}

async function takeDown({ setSource }: App, agent: OAuthUserAgent, source: Source) {
  await call(agent, 'deleteRecord', { repo: agent.sub, collection: COLLECTION, rkey: keyOf(source) })
  setSource(undefined)
}

async function signIn({ session, currentDot, dotUrl }: App, handle: string) {
  if (!LOCAL && location.origin !== SITE) throw new Problem(`Publishing only works at ${SITE}`)
  const identifier = handle.trim().replace(/^@/, '')
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(identifier)) throw new Problem('Enter your whole handle, such as you.bsky.social.')
  // This page is left, and comes back with what the browser has kept.
  if (!(await session.keep()) || !dotUrl(currentDot())) throw new Problem('This browser could not keep the dot, so it would be lost while you sign in.')
  let target: Account
  try {
    target = await resolve(identifier)
  } catch (error) {
    throw error instanceof AtError && error.status < 500 ? new Problem('There is no account with this handle.') : error
  }
  const url = await createAuthorizationUrl({ target: { type: 'account', identifier: target.did }, scope: SCOPE })
  if (!/^https?:$/.test(url.protocol)) throw new Problem('The server of this account is not secure.')
  sessionStorage.setItem(PENDING, currentDot())
  location.assign(url)
}

let dialog: HTMLDialogElement | undefined

export function openPublish(app: App, note = '') {
  if (!dialog) {
    style(css)
    dialog = element('dialog', { id: 'publish' })
    dialog.setAttribute('closedby', 'any')
    dialog.setAttribute('aria-labelledby', 'publish-title')
    document.querySelector('main')!.before(dialog)
  }
  const box = dialog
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
      show()
      say(explain(error), true)
    }
    busy = false
  }

  const showLogin = () => {
    const field = element('input', { id: 'publish-handle', name: 'handle', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, required: true, placeholder: 'you.bsky.social' })
    const form = element('form', {}, element('label', { htmlFor: field.id }, 'Your handle'), field, element('button', { className: 'key ink' }, 'Sign in'))
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      const handle = field.value
      void during('Looking for your account…', async () => {
        await signIn(app, handle)
        say('Going to the server of your account…')
      }).then(() => {
        // Shown again if that failed.
        const again = box.querySelector<HTMLInputElement>('#publish-handle')
        if (again && again !== field) (again.value = handle), again.focus()
      })
    })
    body.replaceChildren(form)
  }

  const showAccount = (agent: OAuthUserAgent) => {
    const source = own(agent, app.currentSource())
    const who = element('strong', {}, agent.sub)
    void resolve(agent.sub).then(({ handle }) => handle !== 'handle.invalid' && (who.textContent = `@${handle}`)).catch(() => {})
    const main = button(source ? 'Update and copy link' : 'Publish and copy link', () => during(source ? 'Updating…' : 'Publishing…', async () => {
      const link = publish(app, agent).then(app.atLink)
      // Started now, as Safari only lets a page copy right when it is clicked.
      const copied = app.copy(link).then(() => true, () => false)
      await link
      const done = await copied
      show()
      say(`${source ? 'Updated' : 'Published'}. ${done ? 'The link is copied.' : 'Copy the link from here.'}`)
    }), 'key ink')
    const links: HTMLElement[] = []
    if (source) {
      const link = element('input', { readOnly: true, value: app.atLink(linkOf(source.uri)), ariaLabel: 'Link to the published dot' })
      link.addEventListener('focus', () => link.select())
      links.push(link)
    }
    body.replaceChildren(element('p', {}, text('Signed in as '), who), ...links, main, element('div', { className: 'others' },
      ...(source ? [button('Take down', () => during('Taking it down…', async () => {
        await takeDown(app, agent, source)
        show()
        say('Taken down. You still have the dot here.')
      }))] : []),
      button('Sign out', () => during('Signing out…', async () => {
        // Forgotten here either way, even if the server does not hear of it.
        await agent.signOut().catch(() => {})
        show()
        say('Signed out.')
      })),
    ))
  }

  const show = () => {
    const agent = account()
    // What was pressed goes away with the rest.
    const inside = body.contains(document.activeElement)
    if (agent) showAccount(agent)
    else showLogin()
    if (inside) body.querySelector<HTMLElement>('.key, input')!.focus()
  }

  box.replaceChildren(
    element('h1', { id: 'publish-title' }, 'Publish'),
    element('p', {}, 'Puts this dot into your own account on AT Protocol, such as the one you have with Bluesky, and gives you a short link.'),
    element('p', {}, 'Everyone can read what is published. Others may keep copies, even after you take it down. Later edits stay here until you update it.'),
    body, status,
    button('Close', () => box.close()),
  )
  if (!('closedBy' in HTMLDialogElement.prototype)) box.onclick = ({ target, offsetX, offsetY }) => {
    if (target === box && (offsetX < 0 || offsetY < 0 || offsetX > box.offsetWidth || offsetY > box.offsetHeight)) box.close()
  }
  show()
  if (!box.open) box.showModal()
  body.querySelector<HTMLElement>('input:not([readonly]), .key')!.focus()
  if (note) say(note, true)
}
