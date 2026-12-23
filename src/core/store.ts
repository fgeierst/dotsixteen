// Where dots live. Today: the URL. A server-backed store can replace these two functions.
import { run } from './background'
import { decodeDot, encodeDot } from './codec'
import type { Dot } from './dot'
import { dotId, rememberDot } from './dots'

const PARAM = 'dot'
/** Firefox refuses URLs above 1 MiB, Chrome above 2 MiB. That is several megabytes of code. */
const MAX_LINK = 1_000_000

/** `#dot=` is what we write (never sent to a server, no length limit there). `?dot=` is read too, and `pen`, the name in the first links. */
const linkedDot = () => {
  const params = new URLSearchParams(`${location.hash.slice(1)}&${location.search.slice(1)}`)
  return params.get(PARAM) ?? params.get('pen')
}

let id = ''
/** Which of the recent dots this page shows. Kept, because the address may already be the next dot's. */
export const currentDot = () => (id ||= dotId(linkedDot()))

export async function loadDot(): Promise<Dot | null> {
  const text = linkedDot()
  return text ? decodeDot(text) : null
}

/** Resolves with the length of the link. Throws if the dot does not fit. */
export async function saveDot(dot: Dot): Promise<number> {
  const text = await run('encodeDot', dot).catch(() => encodeDot(dot))
  if (text.length > MAX_LINK) throw new Error('Dot does not fit in a link')
  history.replaceState({ id: currentDot() }, '', `${location.pathname}#${PARAM}=${text}`)
  rememberDot(currentDot(), dot.title, text)
  return location.href.length
}
