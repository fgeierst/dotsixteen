// Where dots live. Today: the URL. A server-backed store can replace these two functions.
import { run } from './background'
import { decodeDot, encodeDot } from './codec'
import type { Dot } from './dot'
import { dotId, recentDots, rememberDot } from './dots'
import { VIEW } from './mirror'

const PARAM = 'dot'
/** Firefox refuses URLs above 1 MiB, Chrome above 2 MiB. That is several megabytes of code. */
const MAX_LINK = 1_000_000

/** `#dot=` is what we write (never sent to a server, no length limit there); `?dot=` is read too. */
const linkedDot = () =>
  new URLSearchParams(location.hash.slice(1)).get(PARAM) ?? new URLSearchParams(location.search).get(PARAM)

/** The address we last wrote. If it is another one now, this page is about to be replaced. */
let address = location.href

let id = ''
/** Which of the recent dots this page shows. Kept, because the address may already be the next dot's. */
export const currentDot = () => (id ||= dotId(linkedDot()))

/** Whether this browser has the dot. If not, someone else has sent the link. */
export const isKnown = () => recentDots().some(({ id }) => id === currentDot())

/** Shows only the result. It holds no code, see mirror.ts. */
export const previewLink = () => `./#${VIEW}=${currentDot()}`

/** From here on this page is a new dot. Back returns to the one it came from. */
export function forkDot() {
  id = crypto.randomUUID()
  history.pushState({ id }, '')
}

export async function loadDot(): Promise<Dot | null> {
  const text = linkedDot()
  return text ? decodeDot(text) : null
}

/** What the link holds. Throws if the dot does not fit. */
export async function packDot(dot: Dot): Promise<string> {
  const text = await run('encodeDot', dot).catch(() => encodeDot(dot))
  if (text.length > MAX_LINK) throw new Error('Dot does not fit in a link')
  return text
}

/** Resolves with the length of the link. Throws if the dot does not fit. */
export async function saveDot(dot: Dot): Promise<number> {
  const text = await packDot(dot)
  rememberDot(currentDot(), dot.title, text)
  if (location.href === address) {
    history.replaceState({ id: currentDot() }, '', `${location.pathname}#${PARAM}=${text}`)
    address = location.href
  }
  return location.href.length
}
