// Where pens live. Today: the URL. A server-backed store can replace these two functions.
import { run } from './background'
import { decodePen, encodePen } from './codec'
import type { Pen } from './pen'
import { penId, rememberPen } from './pens'

const PARAM = 'pen'
/** Firefox refuses URLs above 1 MiB, Chrome above 2 MiB. That is several megabytes of code. */
const MAX_LINK = 1_000_000

/** `#pen=` is what we write (never sent to a server, no length limit there); `?pen=` is read too. */
const linkedPen = () =>
  new URLSearchParams(location.hash.slice(1)).get(PARAM) ?? new URLSearchParams(location.search).get(PARAM)

let id = ''
/** Which of the recent pens this page shows. Kept, because the address may already be the next pen's. */
export const currentPen = () => (id ||= penId(linkedPen()))

export async function loadPen(): Promise<Pen | null> {
  const text = linkedPen()
  return text ? decodePen(text) : null
}

/** Resolves with the length of the link. Throws if the pen does not fit. */
export async function savePen(pen: Pen): Promise<number> {
  const text = await run('encodePen', pen).catch(() => encodePen(pen))
  if (text.length > MAX_LINK) throw new Error('Pen does not fit in a link')
  history.replaceState({ id: currentPen() }, '', `${location.pathname}#${PARAM}=${text}`)
  rememberPen(currentPen(), pen.title, text)
  return location.href.length
}
