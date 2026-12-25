// Where dots live: in the URL. Published ones are read from AT Protocol, see at.ts, and go on in the URL once they are edited.
import { run } from '@dotsixteen/dot/background'
import { decodeDot, encodeDot } from '@dotsixteen/dot/codec'
import type { Dot } from '@dotsixteen/dot/dot'
import { dotId, latestLink, loadSource, recentDots, rememberDot, saveSource, type Source } from './dots'
import { VIEW } from './mirror'

const PARAM = 'dot'
/** A published dot: `#at=<account>/<key>`. */
const AT = 'at'
/** Firefox refuses URLs above 1 MiB, Chrome above 2 MiB. That is several megabytes of code. */
const MAX_LINK = 1_000_000

/** `#dot=` is what we write (never sent to a server, no length limit there); `?dot=` is read too. */
const linkedDot = () =>
  new URLSearchParams(location.hash.slice(1)).get(PARAM) ?? new URLSearchParams(location.search).get(PARAM)

const publishedDot = () => new URLSearchParams(location.hash.slice(1)).get(AT)
export const atLink = (link: string) => `${location.origin}/#${AT}=${link}`

/** The address we last wrote. If it is another one now, this page is about to be replaced. */
let address = location.href

/** Puts a dot in the address, and when: see latestLink(). */
function show(link: string) {
  history.replaceState({ id: currentDot(), time: Date.now() }, '', `${location.pathname}#${PARAM}=${link}`)
  address = location.href
}

let id = ''
/** Which of the recent dots this page shows. Kept, because the address may already be the next dot's. */
export const currentDot = () => (id ||= dotId(linkedDot()))

let source: Source | undefined
/** Where the dot of this page is published, or what it was made from. */
export const currentSource = () => (source ??= loadSource(currentDot()))
export function setSource(to: Source | undefined) {
  source = to
  saveSource(currentDot(), to)
}
/** Whether the address is that of a published dot. It is short, and stays until the first edit. */
export const isPublishedLink = () => !!publishedDot()

/** Whether this browser has the dot. If not, someone else has sent the link. */
export const isKnown = () => recentDots().some(({ id }) => id === currentDot())

/** Shows only the result. It holds no code, see mirror.ts. */
export const previewLink = () => `./#${VIEW}=${currentDot()}`

/** From here on this page is a new dot. Back returns to the one it came from. False if this page is about to be replaced. */
export function forkDot(): boolean {
  if (location.href !== address) return false
  const from = currentSource()
  source = from && { ...from, fork: true }
  id = crypto.randomUUID()
  history.pushState({ id }, '')
  return true
}

export async function loadDot(): Promise<Dot | null> {
  const text = latestLink(linkedDot())
  const at = !text && publishedDot()
  if (at) {
    const found = await (await import('./at')).read(at)
    source = found.source
    return found.dot
  }
  if (!text) return null
  if (text !== linkedDot()) show(text)
  return decodeDot(text)
}

/** After a login elsewhere: this page is that dot again. */
export function resumeDot(id: string | null) {
  history.replaceState(id && { id }, '', location.pathname)
  address = location.href
}

/** What the link holds. Throws if the dot does not fit. */
export async function packDot(dot: Dot): Promise<string> {
  const text = await run('encodeDot', dot).catch(() => encodeDot(dot))
  if (text.length > MAX_LINK) throw new Error('Dot does not fit in a link')
  return text
}

/** Resolves with the length of the link. Throws if the dot does not fit. The dot must not change meanwhile. */
export async function saveDot(dot: Dot): Promise<number> {
  // Not after the wait: by then this page may show a fork.
  const id = currentDot()
  const text = await packDot(dot)
  rememberDot(id, dot.title, text)
  if (id === currentDot()) {
    if (source) saveSource(id, source)
    if (location.href === address) show(text)
  }
  return location.href.length
}
