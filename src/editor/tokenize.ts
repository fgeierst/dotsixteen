// TextMate-style tokenizer. Adapted from MicroLighter by Dave Rupert (MIT, see
// LICENSE-microlighter). Changes: it returns tokens instead of creating DOM ranges,
// runs synchronously, stops at a given offset, and keeps compiled rules between runs.
import css from 'microlighter/grammars/css.js'
import html from 'microlighter/grammars/html.js'
import js from 'microlighter/grammars/javascript.js'

type Captures = Record<string, { name: string }>
type Rule = {
  include?: string
  name?: string
  contentName?: string
  match?: string
  begin?: string
  end?: string
  captures?: Captures
  beginCaptures?: Captures
  endCaptures?: Captures
  applyEndPatternLast?: boolean
  patterns?: Rule[]
}
type Grammar = { scopeName: string; patterns: Rule[]; repository?: Record<string, Rule> }
type Context = { rule: Rule; grammar: Grammar }
type Offsets = [number, number]
type Match = { indices: (Offsets | undefined)[]; 0?: string }

export const GROUPS = ['string', 'comment', 'keyword', 'number', 'function', 'tag', 'property', 'constant', 'color'] as const
export type Group = (typeof GROUPS)[number]
export type Token = [start: number, end: number, group: Group]

const grammars = { html, css, js } as unknown as Record<string, Grammar>
// Two patterns take seconds on long text without a brace or a colon: bound them.
const [cssRules, jsRules] = [grammars.css.repository!, grammars.js.repository!]
cssRules['rule-set'].begin = cssRules['rule-set'].begin!.replace('[^@{};<]*?', '[^@{};<]{0,200}?')
jsRules.properties.match = jsRules.properties.match!.replace('|', '|(?<![\\w$])')
// It knows colors only as `#abc`.
export const COLORS = 'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
cssRules.values.patterns!.push({ match: `(?<![\\w-])(?:${COLORS.replaceAll(' ', '|')})(?![\\w(-])`, name: 'constant.other.color' })
// Dots are plain JS, where `i<n` is a comparison and not the start of a JSX tag.
grammars.js.patterns = grammars.js.patterns.filter((r) => !r.include?.startsWith('#jsx'))

const byScope = new Map(Object.values(grammars).map((g) => [g.scopeName, g]))

/** The few colors we use, by the start of the TextMate scope. First match wins. */
const SCOPES: [RegExp, Group][] = [
  [/^comment/, 'comment'],
  [/^string(?!\.unquoted\.raw)|^punctuation\.definition\.string/, 'string'],
  [/^constant\.numeric/, 'number'],
  [/^constant\.other\.color/, 'color'],
  [/^(constant|support\.class)/, 'constant'],
  [/^(keyword|storage)/, 'keyword'],
  [/^entity\.name\.(tag|selector)/, 'tag'],
  [/^(entity\.name\.property|entity\.other\.attribute-name|support\.type|variable)/, 'property'],
  [/^entity\.name/, 'function'],
]
const groups = new Map<string, Group | undefined>()
const groupOf = (scope: string) => {
  if (!groups.has(scope)) groups.set(scope, SCOPES.find(([re]) => re.test(scope))?.[1])
  return groups.get(scope)
}

const regexes = new Map<string, RegExp>()
const NO_MATCH: Match = { indices: [[Infinity, Infinity]] }
const NO_RULES: Rule[] = []
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const expanded = new WeakMap<Rule[], Map<Grammar, Context[]>>()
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
      let same = 0
      while (same < known.length && known[same] === text[same]) same++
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
  const tokens: Token[] = []
  // Per pattern, its next match: most patterns match rarely, so most lookups are free.
  const next = new Map<string, Match>()

  const add = (span: Offsets | undefined, scope?: string) => {
    const group = span && scope && span[0] < span[1] ? groupOf(scope) : undefined
    if (group) tokens.push([span![0], span![1], group])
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
