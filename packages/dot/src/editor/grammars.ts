// The grammars from MicroLighter (MIT, see LICENSE-microlighter), reduced to what tokenize.ts uses.
// The build runs this file and puts only the result in the app, see plugins.ts.
import css from 'microlighter/grammars/css.js'
import html from 'microlighter/grammars/html.js'
import js from 'microlighter/grammars/javascript.js'
import md from './markdown.ts'

export type Captures = Record<string, { name?: Group }>
export type Rule = {
  include?: string
  name?: Group
  contentName?: Group
  match?: string
  begin?: string
  end?: string
  captures?: Captures
  beginCaptures?: Captures
  endCaptures?: Captures
  applyEndPatternLast?: boolean
  patterns?: Rule[]
}
export type Grammar = { scopeName: string; patterns: Rule[]; repository?: Record<string, Rule> }

export const GROUPS = ['string', 'comment', 'keyword', 'number', 'function', 'tag', 'property', 'constant', 'color'] as const
export type Group = (typeof GROUPS)[number]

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

/** Without the names that have no color, and without JSX: dots are plain JS, where `i<n` is a comparison and not the start of a tag. */
const reduce = (grammar: object): Grammar =>
  JSON.parse(JSON.stringify(grammar, (key, value) => {
    if (key.startsWith('jsx-') || key === 'dependencies') return
    if (key === 'patterns') return value.filter((rule: { include?: string }) => !rule.include?.startsWith('#jsx-'))
    return key === 'name' || key === 'contentName' ? SCOPES.find(([re]) => re.test(value))?.[1] : value
  }))

export const grammars: Record<string, Grammar> = { html: reduce(html), css: reduce(css), js: reduce(js), md: reduce(md) }

// Two patterns take seconds on long text without a brace or a colon: bound them.
const [cssRules, jsRules] = [grammars.css.repository!, grammars.js.repository!]
cssRules['rule-set'].begin = cssRules['rule-set'].begin!.replace('[^@{};<]*?', '[^@{};<]{0,200}?')
jsRules.properties.match = jsRules.properties.match!.replace('|', '|(?<![\\w$])')

// A slash after a value divides, also with spaces between them. After a word like `return` it begins a regular expression.
// In `if (a) /b/.test(c)` it would too, but nothing here tells that from a division, which is far more common.
const REGEXP_AFTER = 'await|case|delete|do|else|in|instanceof|new|of|return|throw|typeof|void|yield'
jsRules.regexp.match = jsRules.regexp.match!.replace('(?<![\\w)$\\]])', `(?:(?<![\\w)$\\]][ \\t]{0,99})|(?<=(?<![\\w$.])(?:${REGEXP_AFTER})[ \\t]{0,99}))`)
