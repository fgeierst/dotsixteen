// Code is mostly half written when a list is asked for: gives a tree anyway.
import type { Options, parse as Parse, Program } from 'acorn'

type Bracket = { o: string; at: number; head?: string; semis: number }
/** With the code that was parsed, which may not be the text that was given. */
export type Tree = Program & { code: string }

const TOKEN = /\/\/.*|\/\*[^]*?(?:\*\/|$)|'(?:[^'\\\n]|\\[^])*'?|"(?:[^"\\\n]|\\[^])*"?|(?<=(?:^|[=(,:[!&|?{};+\n]|return)\s*)\/(?![*\/])(?:[^\/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/|[\w$]+|\s+|[^]/y
const IN_TEMPLATE = /\\[^]|\$\{|`|[^\\$`]+|\$/y
// Without a prototype: a token can be `constructor`.
const CLOSE = { __proto__: null, '(': ')', '[': ']', '{': '}', '`': '`' } as unknown as Record<string, string>
/** The brackets still open at the end of a text, innermost last: { o, at, head: the word of `if (`, semis }. */
const open = (text: string) => {
  const stack: Bracket[] = []
  let word = ''
  for (let i = 0; i < text.length;) {
    const top = stack.at(-1), re = top?.o === '`' ? IN_TEMPLATE : TOKEN
    re.lastIndex = i
    const t = re.exec(text)![0]
    if (t === '`' && top?.o === '`') stack.pop()
    else if (t === '${') stack.push({ o: '{', at: i, semis: 0 })
    else if (top?.o !== '`' || t === '`') {
      if (CLOSE[t]) stack.push({ o: t, at: i, head: t === '(' ? /^(if|for|while)$/.exec(word)?.[0] : undefined, semis: 0 })
      else if (/^[)\]}]$/.test(t)) { const k = stack.findLastIndex((e) => CLOSE[e.o] === t); if (k >= 0) stack.length = k }
      else if (t === ';' && top) top.semis++
      if (t.trim()) word = t
    }
    i += t.length
  }
  return stack
}
const closers = (stack: Bracket[], text: string) => stack.map((e) => e.head ? (e.head === 'for' && !/\s(of|in)\s/.test(text.slice(e.at)) ? ';'.repeat(Math.max(0, 2 - e.semis)) : '') + '){}' : CLOSE[e.o]).reverse().join('')
/** `caret` is where the name after the dot starts. */
export const recover = (parse: typeof Parse, text: string, caret = 0, onComment?: Options['onComment']): Tree | undefined => {
  let at = 0
  const attempt = (code: string): Tree | undefined => {
    try {
      return Object.assign(parse(code, { ecmaVersion: 'latest', sourceType: 'module', allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, allowImportExportEverywhere: true, checkPrivateFields: false, onComment }), { code })
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e
      at = (e as SyntaxError & { pos: number }).pos
    }
  }
  // A dot with nothing after it.
  if (caret && !/[\w$#]/.test(text[caret] ?? '')) text = text.slice(0, caret) + '_' + text.slice(caret)
  let tree = attempt(text)
  if (tree || !caret) return tree ?? attempt(text + closers(open(text), text))
  // The line of the caret is not closed: close it, after all of it or right after the name.
  const word = /[\w$#]*/y; word.lastIndex = caret; word.exec(text)
  const end = word.lastIndex, eol = text.indexOf('\n', end) < 0 ? text.length : text.indexOf('\n', end)
  const sol = text.lastIndexOf('\n', caret - 1) + 1
  const heads = [eol, end].map((to) => text.slice(0, to) + closers(open(text.slice(0, to)).filter((e) => e.at >= sol), text.slice(0, to)))
  // `if (a.` above a body that is there
  if (heads[0].endsWith('{}')) heads.push(heads[0].slice(0, -1))
  for (const head of heads) if (tree = attempt(head + text.slice(eol))) return tree
  // Faults elsewhere: those lines are left out, and what is still open at the end is closed.
  // Then without what follows the caret.
  for (const rest of [text.slice(eol), '']) for (const head of heads) {
    let code = head + rest
    for (let i = 0; i < 6; i++) {
      if (tree = attempt(code + closers(open(code), code))) return tree
      const from = code.lastIndexOf('\n', at - 1) + 1, to = code.indexOf('\n', at) < 0 ? code.length : code.indexOf('\n', at)
      if (from <= caret && to >= caret || !code.slice(from, to).trim()) break
      code = code.slice(0, from) + ' '.repeat(to - from) + code.slice(to)
    }
  }
}
