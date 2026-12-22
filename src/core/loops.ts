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
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit)
    if (!value || typeof (value as Node).type !== 'string') return
    const { type, body } = value as Node & { body: Node }
    if (/^(While|DoWhile|For|ForIn|ForOf)Statement$/.test(type)) inserts.push([body.start, `{${GUARD}();`], [body.end, '}'])
    Object.values(value).forEach(visit)
  }
  visit(ast)
  let out = ''
  let at = 0
  for (const [pos, text] of inserts.sort((a, b) => a[0] - b[0])) {
    out += code.slice(at, pos) + text
    at = pos
  }
  return out + code.slice(at)
}
