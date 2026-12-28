// What gets which color in each language: rules, tried in this order wherever nothing has matched yet. The rest is plain.
// The patterns began as MicroLighter's grammars by Dave Rupert (MIT, see LICENSE-microlighter).
export const GROUPS = ['string', 'comment', 'keyword', 'number', 'tag', 'property', 'constant', 'color'] as const
export type Group = (typeof GROUPS)[number]

/**
 * Without a group, the text is plain: only there so that no other rule sees it. `inner` finds the colors in it.
 * A pattern has to match something, and may only have groups that begin with `(?`: the others are counted, see compile().
 * It may look at most REACH characters around it, see tokenize.ts, and has to stay fast on hostile text.
 */
type Rule = [group: Group | undefined, pattern: RegExp, inner?: Language]
export type Language = { rules: Rule[]; pattern: RegExp }

/** All rules as one pattern, with a group for each: far quicker than to look for each rule on its own. */
const compile = (flags: string, rules: Rule[]): Language =>
  ({ rules, pattern: new RegExp(rules.map(([, { source }]) => `(${source})`).join('|'), `g${flags}`) })

/** One that is not closed ends with its line. */
const quoted: Rule = ['string', /'(?:\\.|[^'\\\r\n])*'?|"(?:\\.|[^"\\\r\n])*"?/]

// In `if (a) /b/.test(c)` begins a regular expression too, but nothing here tells that from a division, which is far more common.
const js = compile('', [
  ['comment', /\/\/.*|\/\*[^]*?(?:\*\/|$)/],
  quoted,
  // A slash after a value divides, also with spaces between them. After a word like `return` it begins a regular expression.
  ['string', /(?:(?<![\w)$\]][ \t]{0,99})|(?<=(?<![\w$.])(?:await|case|delete|do|else|in|instanceof|new|of|return|throw|typeof|void|yield)[ \t]{0,99}))\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\r\n]){0,200}\]|[^/\\\r\n]){1,200}\/[dgimsuvy]*/],
  // Where templates and the code in them begin and end, see tokenize().
  [undefined, /[`{}]/],
  ['property', /(?<=\.|\b(?:const|let|var)\s{1,99})[A-Za-z_$][\w$]*|#[\w$]+/],
  ['keyword', /(?:async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|finally|for|function|if|import|in|instanceof|let|new|return|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|(?:as|from|get|of|set)(?=\s*[\w$"'`[{*#]))(?![\w$])/],
  ['constant', /(?:false|true|Infinity|NaN|null|undefined|(?:Array|BigInt|Boolean|console|customElements|Date|document|Error|JSON|Map|Math|Number|Object|Promise|Reflect|RegExp|Set|String|Symbol|WeakMap|WeakSet|window)(?!\s*[(:]))(?![\w$])/],
  ['property', /[A-Za-z_$][\w$]*(?=\s*:)/],
  ['number', /(?:0[xXoObB][\da-fA-F_]+n?|(?:\d[\d_]*(?:\.\d[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?n?)(?![\w$])/],
  ['keyword', /=>|!==?|={2,3}|[<>]=|\?\.|[+*%&|^!~?:-]/],
  [undefined, /[\w$]+/],
])

const css = compile('i', [
  ['comment', /\/\*[^]*?(?:\*\/|$)/],
  quoted,
  ['keyword', /@[\w-]+|!important\b/],
  [undefined, /(?<=@[\w-]{1,99})[^{};]{1,200}(?={)/],
  // Not one that is far away: half-typed code has no brace at all.
  ['tag', /[^\s@{};](?:[^@{};]{0,200}[^\s@{};])?(?=\s{0,99}{)/],
  ['property', /[a-z-][\w-]*(?=\s*:)|--[\w-]+/],
  ['color', /#(?:(?:[\da-f]{3}){1,2}|(?:[\da-f]{4}){1,2})\b/],
  ['number', /-?(?:\d*\.)?\d+(?:e[+-]?\d+)?(?:[a-z]+|%)?(?![\w-])/],
  ['constant', /(?:auto|currentcolor|inherit|initial|none|normal|revert|revert-layer|transparent|unset)(?![\w-])/],
  ['keyword', /[+*/]|-(?=\s)/],
  [undefined, /[\w-]+/],
])

const entity: Rule = ['constant', /&(?:#\d+|#x[\da-f]+|[a-z]\w+);/]

/** In quotes. One that is still open goes on to the end, as in browsers. */
const VALUE = `"[^"]*(?:"|$)|'[^']*(?:'|$)`
/** Code in such a value. */
const codeIn = (language: Language) => compile('', [
  ['string', /^["']|["']$/],
  [undefined, /[^]+(?=["']$)|[^]+/, language],
])
/** From < to >. */
const tag = compile('i', [
  ['tag', /(?<=^<\/?)[a-z][\w.:-]*/],
  [undefined, new RegExp(`(?<=\\sstyle\\s*=\\s*)(?:${VALUE})`), codeIn(css)],
  [undefined, new RegExp(`(?<=\\son[a-z]+\\s*=\\s*)(?:${VALUE})`), codeIn(js)],
  ['string', new RegExp(`${VALUE}|(?<==\\s*)[^\\s"'=<>]+`), compile('i', [entity])],
  ['property', /[^\s"'=<>/]+/],
])
/** What follows the start of such an element. Browsers read it to its first end tag, whatever is around that. */
const inside = (name: string) => new RegExp(`(?<=<${name}\\b(?:${VALUE}|[^"'<>])*>)(?!</${name}\\b)[^]+?(?=</${name}\\b|$)`)

const html = compile('i', [
  ['comment', /<!--[^]*?(?:-->|$)/],
  ['keyword', /<!doctype\b[^>]*>/],
  [undefined, inside('style'), css],
  [undefined, inside('script'), js],
  [undefined, inside('(?:textarea|title)')],
  [undefined, new RegExp(`</?[a-z](?:${VALUE}|[^"'<>])*>?`), tag],
  entity,
  [undefined, /[^<&]+/],
])

/** The Markdown that is worth a color. */
const md = compile('m', [
  ['comment', /<!--[^]*?(?:-->|$(?![^]))/],
  ['string', /^ *(?:```[^]*?(?:^ *``` *$|$(?![^]))|~~~[^]*?(?:^ *~~~ *$|$(?![^])))/],
  ['tag', /^ {0,3}#{1,6} .*/],
  ['comment', /^ *>.*/],
  ['keyword', /(?<=^[ \t]{0,99})(?:[-+*]|\d{1,9}[.)])(?= )/],
  ['string', /``.{1,200}?``|`[^`\n]{1,200}`/],
  ['property', /!?\[[^\]\n]{0,200}\]\([^)\n]{0,200}\)/],
  [undefined, /\w+/],
])

export const languages = { html, css, js, md }

/** The names of colors, separated by spaces. They come after the start: until then CSS knows colors only as `#abc`. */
export function learnColors(names: string) {
  const color: Rule = ['color', new RegExp(`(?:${names.replaceAll(' ', '|')})(?![\\w(-])`)]
  // Before the last rule, which is for any other word. In place, because HTML has CSS in it.
  Object.assign(css, compile('i', css.rules.toSpliced(-1, 0, color)))
}
