// Finds what gets a color in the code. What that is stands in languages.ts.
import { languages, type Group, type Language } from './languages.ts'
import { most } from './most.ts'

export type Token = [start: number, end: number, group: Group]

/** How far a pattern may look ahead or behind. Closer to an edit, an old result is not trusted. */
const REACH = 300

/**
 * A tokenizer that remembers places between top-level tokens, where scanning can resume.
 * So the cost of an edit depends on the lines shown, not on how far down they are.
 */
export function createTokenizer(language: keyof typeof languages) {
  let known = ''
  let resumable = [0]
  /** All tokens that overlap text[from, to), and maybe some before it. */
  return (text: string, from: number, to: number): Token[] => {
    if (text !== known) {
      const same = most(known.length, (n) => text.slice(0, n) === known.slice(0, n))
      resumable = resumable.filter((at) => at === 0 || at <= same - REACH)
      known = text
    }
    resumable = resumable.filter((at) => at <= from)
    return tokenize(text, language, to, resumable)
  }
}

/** The text of a template, up to its end or to the code in it. */
const TEMPLATE = /(?:\\?[^])*?(?:`|\$\{|$)/y

/**
 * The tokens that begin in text[0, limit), in the order of their start; nested tokens follow their parent.
 * With `resumable`, starts at its last entry and adds the places it passes.
 */
export function tokenize(text: string, language: keyof typeof languages, limit = text.length, resumable = [0]): Token[] {
  const tokens: Token[] = []
  scan(text, languages[language], limit, tokens, 0, resumable)
  return tokens
}

/** `offset`: where this text begins in the whole one. */
function scan(text: string, { rules, pattern }: Language, limit: number, tokens: Token[], offset = 0, resumable = [0]) {
  /** What is open where there is code in a template: that template, and braces in it. */
  const open: string[] = []
  let at = resumable.at(-1)!
  while (at < limit) {
    pattern.lastIndex = at
    const match = pattern.exec(text)
    if (!match || match.index >= limit) break
    const start = match.index
    if (!open.length && start > resumable.at(-1)! + REACH) resumable.push(start)
    const [found] = match
    // The first is the whole match, and then there is one for each rule.
    const [group, , inner] = rules[match.indexOf(found, 1) - 1]
    at = start + found.length
    if (found === '`' || (found === '}' && open.pop() === '`')) {
      TEMPLATE.lastIndex = at
      const [rest] = TEMPLATE.exec(text)!
      at += rest.length
      if (rest.endsWith('${')) open.push('`')
      tokens.push([offset + start, offset + at, 'string'])
    } else if (found === '{' && open.length) open.push(found)
    else if (group) tokens.push([offset + start, offset + at, group])
    if (inner) scan(found, inner, limit - start, tokens, offset + start)
  }
}
