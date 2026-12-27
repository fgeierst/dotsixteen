// TextMate-style tokenizer. Adapted from MicroLighter by Dave Rupert (MIT, see
// LICENSE-microlighter). Changes: it returns tokens instead of creating DOM ranges,
// runs synchronously, stops at a given offset, and keeps compiled rules between runs.
import { grammars, type Captures, type Grammar, type Group, type Rule } from './grammars.ts'
import { most } from './most.ts'

type Context = { rule: Rule; grammar: Grammar }
type Offsets = [number, number]
type Match = { indices: (Offsets | undefined)[]; 0?: string }

export type Token = [start: number, end: number, group: Group]

const byScope = new Map(Object.values(grammars).map((g) => [g.scopeName, g]))

const regexes = new Map<string, RegExp>()
const NO_MATCH: Match = { indices: [[Infinity, Infinity]] }
const NO_RULES: Rule[] = []
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

let expanded = new WeakMap<Rule[], Map<Grammar, Context[]>>()
/** Resolves includes into a flat list of rules, once per rule list. */
function expand(rules: Rule[], grammar: Grammar, base: Grammar): Context[] {
  let perBase = expanded.get(rules)
  if (!perBase) expanded.set(rules, (perBase = new Map()))
  let contexts = perBase.get(base)
  if (!contexts) perBase.set(base, (contexts = resolve(rules, grammar, base, new Set())))
  return contexts
}

function resolve(rules: Rule[], grammar: Grammar, base: Grammar, active: Set<string>): Context[] {
  return rules.flatMap((rule): Context[] => {
    if (!rule.include) return rule.match || (rule.begin && rule.end) ? [{ rule, grammar }] : []
    const key = `${grammar.scopeName}:${rule.include}`
    if (active.has(key)) return []
    const [scope, name] = rule.include.split('#')
    const target = scope === '$base' ? base : !scope || scope === '$self' ? grammar : byScope.get(scope)
    if (!target) return []
    const entry = name ? target.repository?.[name] : target
    if (!entry) return []
    const own = entry as Rule
    const list = own.match || own.begin ? [own] : (entry.patterns ?? [])
    return resolve(list, target, base, new Set(active).add(key))
  })
}

/** The CSS grammar knows colors only as `#abc`. Their names, separated by spaces, come after the start. */
export function learnColors(names: string) {
  grammars.css.repository!.values.patterns!.push({ match: `(?<![\\w-])(?:${names.replaceAll(' ', '|')})(?![\\w(-])`, name: 'color' })
  expanded = new WeakMap()
}

/** How far a pattern may look ahead or behind. Closer to an edit, an old result is not trusted. */
const REACH = 300

/**
 * A tokenizer that remembers places between top-level tokens, where scanning can resume.
 * So the cost of an edit depends on the lines shown, not on how far down they are.
 */
export function createTokenizer(language: string) {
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

/**
 * Tokens of text[0, limit), in document order of their start; nested tokens follow their parent.
 * With `resumable`, starts at its last entry and adds the places it passes.
 */
export function tokenize(text: string, language: string, limit = text.length, resumable = [0]): Token[] {
  const base = grammars[language]
  // What the last lines are can depend on what follows, as a selector on its brace.
  limit = Math.min(text.length, limit + REACH)
  // Without the rest: a pattern that does not come again would be looked for in all of it.
  text = text.slice(0, limit)
  const tokens: Token[] = []
  // Per pattern, its next match: most patterns match rarely, so most lookups are free.
  const next = new Map<string, Match>()

  const add = (span: Offsets | undefined, group?: Group) => {
    if (span && group && span[0] < span[1]) tokens.push([span[0], span[1], group])
  }
  const addCaptures = (match: Match, captures?: Captures) => {
    for (const i in captures) add(match.indices[+i], captures[i].name)
  }
  const exec = (pattern: string, start: number, end: number): Match | null => {
    let match = next.get(pattern)
    if (!match || match.indices[0]![0] < start) {
      let regex = regexes.get(pattern)
      if (!regex) regexes.set(pattern, (regex = new RegExp(pattern, 'dgm')))
      regex.lastIndex = start
      match = (regex.exec(text) as Match | null) ?? NO_MATCH
      next.set(pattern, match)
    }
    const [from, to] = match.indices[0]!
    return from < end && to <= end ? match : null
  }

  type Closing = { pattern: string; last?: boolean }
  const scan = (rules: Rule[], start: number, end: number, grammar: Grammar, closing?: Closing) => {
    const contexts = expand(rules, grammar, base)
    let cursor = start
    while (cursor < end) {
      if (!closing && cursor > resumable.at(-1)! + REACH && cursor < limit - REACH) resumable.push(cursor)
      let winner: Context | undefined
      let match: Match | undefined
      let at = Infinity
      for (const context of contexts) {
        const m = exec(context.rule.match ?? context.rule.begin!, cursor, end)
        if (m && m.indices[0]![0] < at) {
          winner = context
          match = m
          at = m.indices[0]![0]
        }
        // No other can match earlier, and of two in one place the first one wins.
        if (at === cursor) break
      }
      const close = closing && exec(closing.pattern, cursor, end)
      if (close) {
        const [from, to] = close.indices[0]!
        if (from < at || (from === at && !closing.last)) return { contentEnd: from, end: to, match: close }
      }
      if (!winner || !match) break

      const { rule } = winner
      const span = match.indices[0]!
      if (rule.match) {
        add(span, rule.name)
        addCaptures(match, rule.captures)
        cursor = Math.max(span[1], cursor + 1)
        continue
      }
      const slot = tokens.length
      const pattern = rule.end!.replace(/\\(\d+)/g, (ref, i) => {
        const group = match.indices[i]
        return group ? escapeRegex(text.slice(...group)) : ref
      })
      const inner = scan(rule.patterns ?? NO_RULES, span[1], end, winner.grammar, { pattern, last: rule.applyEndPatternLast })
      const children = tokens.splice(slot)
      add([span[0], inner.end], rule.name)
      add([span[1], inner.contentEnd], rule.contentName)
      addCaptures(match, rule.beginCaptures ?? rule.captures)
      for (const child of children) tokens.push(child)
      if (inner.match) addCaptures(inner.match, rule.endCaptures ?? rule.captures)
      cursor = Math.max(inner.end, cursor + 1)
    }
    return { contentEnd: end, end, match: undefined }
  }

  scan(base.patterns, resumable.at(-1)!, limit, base)
  return tokens
}
