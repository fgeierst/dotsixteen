// Reads an error of the dot: which language it is in, which line, and what it says. For errors.ts, which shows it.
import type { Field } from './dot'
import { CALLS } from './guard.ts'
import type { Frame } from './preview'

/** What the loop guard puts in, see loops.ts. */
const GUARDS = new RegExp(CALLS.map((call) => call.replace(/[()]/g, '\\$&')).join('|'), 'g')
/** From a column in a line that runs to the one in the line as it was written. */
export function columnOf(runs: string, written: string, column: number) {
  let at = column
  for (const { index, 0: guard } of runs.matchAll(GUARDS)) if (index < column) at -= Math.min(guard.length, column - index)
  return Math.min(at, written.length)
}

/** Where a line of the old text begins in the new one. Nothing if that line was edited. */
export function moved(before: string, now: string, start: number): number | undefined {
  if (before === now) return start
  const next = before.indexOf('\n', start)
  const end = next < 0 ? before.length : next
  const isLine = (at: number) => (!at || now[at - 1] === '\n') && (at + end - start === now.length || now[at + end - start] === '\n')
  if (now.startsWith(before.slice(0, end)) && isLine(start)) return start
  const at = start + now.length - before.length
  if (at >= 0 && now.endsWith(before.slice(start)) && isLine(at)) return at
}

/** In short, and in full. Browsers put `Uncaught` first, and then which method of what has failed. */
export function wording(message: string) {
  const full = message.replace(/^Uncaught (\(in promise\) )?/, '').replace(/^(SyntaxError: )Failed to execute 'write' on 'Document': /, '$1').slice(0, 1000)
  return { full, short: full.replace(/^\w*(Error|Exception): (?=.)/, '').replace(/^Failed to [^:]+: (?=.)/, '').replace(/\.$/, '') }
}

export type Found = { field: Field; short: string; full: string; line?: { start: number; column: number } }

/** Which language it is in, and where. `error` comes from the dot, so it may be anything. */
export function find({ error, js, dot, page }: Pick<Frame, 'error' | 'js' | 'dot'> & { page?: string }): Found {
  const [message, stack] = [error![0], error![1]].map((part) => String(part))
  const words = wording(message)
  const lines = js.split('\n')
  // The script has a name, and a line for that above the first.
  const places = [...stack.matchAll(/\bdot\.js:(\d+):(\d+)/g)]
  let [row, column] = (places[0] ?? []).slice(1).map(Number)
  // Until it is parsed, a page that was loaded counts from its top.
  if (page && places.length === 1 && /SyntaxError/.test(message) && stack.includes('#dot.js')) row -= page.split('\n').length - lines.length - 1
  row -= 2
  if (!(row >= 0 && row < lines.length)) return { ...words, field: /<script|\son\w+\s*=/i.test(dot.html) ? 'html' : 'js' }
  const start = lines.slice(0, row).reduce((sum, line) => sum + line.length + 1, 0)
  return { ...words, field: 'js', line: { start, column: columnOf(dot.js.split('\n')[row] ?? '', lines[row], column - 1) } }
}
