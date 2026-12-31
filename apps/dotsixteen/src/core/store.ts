// Where dots live: in the URL. Those that link to an account are read from AT Protocol, see at.ts, and go on in the URL once they are edited.
import { run } from '@dotsixteen/dot/background'
import { decodeDot, encodeDot } from '@dotsixteen/dot/codec'
import { FIELDS, type Dot } from '@dotsixteen/dot/dot'
import { dotId, forgetDot, isPublicDot, latestLink, linkOf, loadSource, recentDots, rememberDot, savedAccount, saveSource, type Source } from './dots'
import { VIEW } from './mirror'

const PARAM = 'dot'
/** A published dot: `#at=<account>/<key>`. */
const AT = 'at'
/** Firefox refuses URLs above 1 MiB, Chrome above 2 MiB. That is several megabytes of code. */
const MAX_LINK = 1_000_000

/** `#dot=` is what we write (never sent to a server, no length limit there); `?dot=` is read too, as is all else. */
const linked = (name: string) => new URLSearchParams(`${location.hash.slice(1)}&${location.search.slice(1)}`).get(name)
const linkedDot = () => linked(PARAM)

/** The steps of the dot, for a replay, see docs/STEPS.md. From the address, where they stay, or a record. Only until the first edit, which a fork makes too. */
let steps = linked('steps') ?? ''
export const linkedSteps = () => steps
export const dropSteps = () => (steps = '')

const publishedDot = () => linked(AT)
export const atLink = (link: string) => `${location.origin}/#${AT}=${link}`

/** The address we last wrote. If it is another one now, this page is about to be replaced. */
let address = ''

/** Puts a dot in the address, and when: see latestLink(). */
function show(hash: string) {
  history.replaceState({ id: currentDot(), time: Date.now() }, '', `${location.pathname}${hash}`)
  address = location.href
}
const showDot = (link: string) => show(`#${PARAM}=${link}${steps && `&steps=${steps}`}`)

/** Switches the address bar to `#at=<account>/<key>` for a public dot. */
export function showAt(uri: string) {
  const [, , did, , key] = uri.split('/')
  if (did && key) show(`#${AT}=${did}/${key}`)
}

/** Switches the address bar back to `#dot=<packed>` for a browser-only dot. */
export function showLocal() {
  const link = linkOf(currentDot())
  if (link) showDot(link)
  else show('')
}

let id = ''
/** Which of the recent dots this page shows. Kept, because the address may already be the next dot's. */
export const currentDot = () => (id ||= dotId(linkedDot()))

/** What the dot of this page was made from, until it is among the recent ones. From then on that is with it. */
let source: Source | undefined
/** Whether the address is that of a published dot. It is short, and stays until the first edit. */
export const isPublishedLink = () => !!publishedDot()

/** Whether this browser has the dot. If not, someone else has sent the link. */
export const isKnown = () => recentDots().some(({ id }) => id === currentDot())

/** Shows only the result. It holds no code, see mirror.ts. */
export const previewLink = () => `./#${VIEW}=${currentDot()}`

/** From here on this page is a new dot. Back returns to the one it came from. False if this page is about to be replaced. */
export function forkDot(): boolean {
  if (location.href !== address) return false
  const from = loadSource(currentDot()) ?? source
  source = from?.cid ? { uri: from.uri, cid: from.cid, fork: true } : undefined
  id = crypto.randomUUID()
  history.pushState({ id }, '')
  return true
}

export async function loadDot(): Promise<Dot | null> {
  address = location.href
  let text = latestLink(linkedDot())
  const at = !text && publishedDot()
  const [did, key] = at ? at.split('/') : []
  if (key && savedAccount()?.did === did) {
    // One's own, so this is that dot and not a copy. It may be here already.
    const known = recentDots().find((dot) => {
      const at = loadSource(dot.id)
      return dot.id === key || (at && !at.fork && at.uri.startsWith(`at://${did}/`) && at.uri.endsWith(`/${key}`))
    })
    id = known?.id ?? key
    history.replaceState({ id, time: Date.now() }, '')
    address = location.href
    text = known ? linkOf(id) ?? null : null
  }
  if (at && !text) {
    const found = await (await import('./at')).read(at)
    source = found.source
    steps = found.steps
    return found.dot
  }
  if (!text) return null
  if (isPublicDot(currentDot())) {
    const own = loadSource(currentDot())
    if (own) showAt(own.uri)
  } else if (text !== linkedDot()) {
    steps = '' // Those of an older version.
    showDot(text)
  }
  return decodeDot(text)
}

/** What the link holds. Throws if the dot does not fit. */
export async function packDot(dot: Dot): Promise<string> {
  const text = await run('encodeDot', dot).catch(() => encodeDot(dot))
  if (text.length > MAX_LINK) throw new Error('Dot does not fit in a link')
  return text
}

/** A dot with no attachments and only whitespace in all code/README fields. */
export const isEmptyDot = (dot: Dot) => !dot.files?.length && FIELDS.every((f) => !dot[f].trim())

/** Resolves with the length of the link. Throws if the dot does not fit. The dot must not change meanwhile. */
export async function saveDot(dot: Dot, force = false): Promise<number> {
  // Not after the wait: by then this page may show a fork.
  const id = currentDot()
  if (!force && isEmptyDot(dot) && !isPublicDot(id)) {
    if (linkOf(id)) forgetDot(id)
    if (id === currentDot() && location.href === address && location.hash) show('')
    return location.href.length
  }
  const text = await packDot(dot)
  rememberDot(id, dot.title, text)
  if (id === currentDot()) {
    if (source && !loadSource(id)) saveSource(id, source)
    if (location.href === address) {
      if (isPublicDot(id)) showAt(loadSource(id)!.uri)
      else showDot(text)
    }
  }
  return location.href.length
}
