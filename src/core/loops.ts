import { parse, type Node } from 'acorn'
import { GUARD } from './guard.ts'

/** `while (x) y()` -> `while (x) {__loop();y()}`, for every kind of loop. */
export function guardLoops(code: string): string {
  let ast: Node
  try {
    ast = parse(code, { ecmaVersion: 'latest' })
  } catch {
    return code // Does not parse, so it will not run either.
  }
  const inserts: [at: number, text: string][] = []
  // Not recursive: a long `a + b + c…` is nested deeper than the call stack allows.
  const todo: unknown[] = [ast]
  while (todo.length) {
    const value = todo.pop()
    if (!value || typeof value !== 'object') continue
    const { type, body } = value as Node & { body: Node }
    if (/^(While|DoWhile|For|ForIn|ForOf)Statement$/.test(type)) inserts.push([body.start, `{${GUARD}();`], [body.end, '}'])
    for (const child of Object.values(value)) todo.push(child)
  }
  let out = ''
  let at = 0
  for (const [pos, text] of inserts.sort((a, b) => a[0] - b[0])) {
    out += code.slice(at, pos) + text
    at = pos
  }
  return out + code.slice(at)
}
