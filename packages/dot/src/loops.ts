// Puts the loop guard into code. It reads only as much of JavaScript as that needs: what is a string, a comment, a template
// or a regular expression, and which brackets belong together. A parser that knows all of it weighs 36 kB, for the same result.
import { GUARD } from './guard.ts'

const SPACE = /(?:\s|\/\/.*|\/\*[^]*?(?:\*\/|$))+/y
/** A property goes together with its dot, so it is no keyword: `Symbol.for`, `a. for`, `this.#for`. The dot of `1.` belongs to the number. */
const TOKEN = /\.{3}|\d[\w.]*|(?:\.\s*|#)?(?:[\w$]|[^\s\x00-\x7f])+|"(?:\\[^]|[^\\"\n])*"|'(?:\\[^]|[^\\'\n])*'|\+\+|--|[^]/y
const REGEXP = /\/(?:\\.|\[(?:\\.|[^\\\]\n])*\]|[^\\[/\n])+\//y
/** The text of a template, up to its end or to the next `${`. */
const TEMPLATE = /(?:\\[^]|\$(?!\{)|[^\\$`])*(?:`|\$\{)?/y

/** Words in front of a bracket after which a statement follows. */
const HEAD = /^(for|if|while|with)$/
/** After these a slash begins a regular expression, and after a value it divides. A `}` mostly ends a block, and nobody divides an object. */
const BEFORE_VALUE = /^(await|case|delete|do|else|in|instanceof|new|of|return|throw|typeof|void|yield|\.{3}|[^\w$\]"'.\x80-\uffff])$/

/**
 * Makes every loop call the guard each time around: `while (x) y()` -> `while (__loop(),x) y()`, which is also right for `do`,
 * and `for (…) y()` -> `for (…)if(__loop());else  y()`. So it need not know where a body ends.
 * That `if` has its `else`, so one that follows still belongs to the `if` it was written for.
 *
 * It is there for accidents, and not against attacks, so it leaves out what nobody writes:
 * - A method called `while`, or `for` with an `in` between its brackets, breaks. runner.ts sees that, and runs the code as it was written.
 * - A division right after the `}` of an object, `{} / 2`, is taken for a regular expression if another slash follows in that line. A loop between them has no guard.
 */
export function guardLoops(code: string): string {
  let out = ''
  let copied = 0
  let at = 0
  /** The brackets that are open here: as they are written, or the word in front of `while (`. `loop` is a `for` that is one, and not a method of that name. */
  const open: string[] = []
  let head = ''
  let wantsValue = true

  const take = (pattern: RegExp) => {
    pattern.lastIndex = at
    if (!pattern.test(code)) return ''
    return code.slice(at, (at = pattern.lastIndex))
  }
  const insert = (text: string) => {
    out += code.slice(copied, at) + text
    copied = at
  }

  for (;;) {
    take(SPACE)
    if (at === code.length) return out + code.slice(copied)
    if (wantsValue && code[at] === '/' && take(REGEXP)) {
      wantsValue = false
      continue
    }
    const token = take(TOKEN)
    if ('([{'.includes(token)) {
      open.push(head || token)
      if (head === 'while') insert(`${GUARD}(),`)
    }
    if (open.at(-1) === 'for' && /^(;|in|of)$/.test(token)) open.splice(-1, 1, 'loop')
    const closed = ')]}'.includes(token) ? open.pop() : ''
    if (closed === 'loop') insert(`if(${GUARD}());else `)
    if (token === '`' || closed === '${') {
      wantsValue = take(TEMPLATE).endsWith('{')
      if (wantsValue) open.push('${')
    } else if (token === ')') wantsValue = closed !== '('
    else if (token !== '++' && token !== '--') wantsValue = BEFORE_VALUE.test(token)
    // `for await (` is a head too.
    if (head !== 'for' || token !== 'await') head = HEAD.test(token) ? token : ''
  }
}
