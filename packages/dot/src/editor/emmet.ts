// Abbreviations as in Emmet (https://docs.emmet.io), such as `ul>li.item$*3` and `m10-auto`. It has what one line of
// HTML or CSS can reach, in 10 kB instead of 25. Which abbreviations there are comes from Emmet, see
// build/abbreviations.ts, and test/emmet.test.mjs compares the two.

/** Marks where the caret goes; not a character anyone types. */
export const CARET = '\u0001'

/** Made by the build. Lists are separated by spaces. */
export type Abbreviations = {
  /** To another abbreviation: `bq` to `blockquote`. Several names are separated by `|`. */
  html: Record<string, string>
  /** To a property and its values: `ov` to `overflow:hidden|visible`. Sorted. */
  css: Record<string, string>
  inlineElements: string
  booleanAttributes: string
  /** Properties whose numbers have no unit. */
  unitless: string
}

/** The abbreviation that a line ends with. */
export function extract(line: string, html: boolean): string {
  const open: string[] = []
  let start = line.length
  for (; start; start--) {
    const letter = line[start - 1]
    const inner = open.at(-1)
    if (inner === '{') {
      // Texts may hold anything.
      if (letter === '{') open.pop()
      else if (letter === '}') open.push('{')
    } else if (letter === ')' || html && /[\]}]/.test(letter)) open.push({ ')': '(', ']': '[', '}': '{' }[letter]!)
    else if (letter === '(' || html && /[[{]/.test(letter)) {
      if (open.pop() !== letter) break
    } else if (inner !== '[') {
      if (!/[\w#.*:$!@%^+>/-]/.test(letter)) break
      // In `<p>ul>li`, only the first one ends a tag.
      if (letter === '>' && /^<\/?[\w:-]+(\s[^<>]*)?\/?>$/.test(line.slice(line.lastIndexOf('<', start), start))) break
    }
  }
  return open.length ? '' : line.slice(start).replace(/^[*+>^]+/, '')
}

/** Tries one pattern after the other at the same place, which moves on with what they match. */
const reader = (text: string) => {
  let at = 0
  return {
    eat(pattern: RegExp) {
      const sticky = new RegExp(pattern, pattern.flags + 'y')
      sticky.lastIndex = at
      const found = sticky.exec(text)
      if (found) at = sticky.lastIndex
      return found
    },
    done: () => at === text.length,
  }
}

// HTML

/** As written. A group has only children, and `times`. */
type Item = { group?: boolean; name?: string; text?: string; attributes?: { name: string; value?: string }[]; children: Item[]; times?: number; empty?: boolean }
type Element = { name?: string; text?: string; attributes?: Map<string, string>; children: Element[]; repeated: boolean; empty?: boolean }
/** Where a repeated part is, innermost last. */
type Counter = { index: number; times: number }

const NAME = /(?:\\.|[\w:!äöüÄÖÜ-]|\$#|\$+(?:@\^*-?\d*)?|(?<=\d)\/(?=\d))+/
const TEXT = /\{((?:\\.|[^{}\\]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/
/** With brackets only in pairs, as the last one ends the list of attributes. */
const WORD = /(?:\\.|[^\s"'=()[\]{}\\]|\([^()]*\)|\[[^[\]]*\]|\{[^{}]*\})+/
const ATTRIBUTE = new RegExp(`(${WORD.source})(?:=(?:"((?:\\\\.|[^"\\\\])*)"|'((?:\\\\.|[^'\\\\])*)'|((?:=|${WORD.source})+))?)?`)

function parse(abbreviation: string): Item[] {
  const { eat, done } = reader(abbreviation)
  const times = () => {
    const found = eat(/\*(\d*)/)
    return found ? Number(found[1]) || 1 : undefined
  }
  const attributes = () => {
    const all: { name: string; value?: string }[] = []
    while (!eat(/\s*\]/)) {
      eat(/\s+/)
      const found = eat(ATTRIBUTE)
      if (!found) throw new SyntaxError()
      all.push({ name: found[1], value: found[2] ?? found[3] ?? found[4] })
    }
    return all
  }
  const element = (): Item | undefined => {
    const item: Item = { name: eat(NAME)?.[0], children: [] }
    const isEmpty = () => item.name === undefined && item.text === undefined && !item.attributes
    for (let found; ;) {
      if (!item.times && !isEmpty() && (item.times = times())) continue
      if (item.text === undefined && (found = eat(TEXT))) item.text = found[1]
      else if ((found = eat(/([.#])\1*/))) (item.attributes ??= []).push({ name: found[1] === '.' ? 'class' : 'id', value: eat(NAME)?.[0] })
      else if (eat(/\[/)) (item.attributes ??= []).push(...attributes())
      else break
    }
    if (isEmpty()) return
    if (eat(/\//)) {
      item.empty = true
      item.times ??= times()
    }
    return item
  }
  const group = (): Item => {
    const children = items()
    if (!eat(/\)/)) throw new SyntaxError()
    return { group: true, children, times: times() }
  }
  const items = () => {
    const all: Item[] = []
    /** Where the next one goes: into the last of these. */
    const lists = [all]
    for (let item; (item = eat(/\(/) ? group() : element());) {
      lists.at(-1)!.push(item)
      if (eat(/>/)) lists.push(item.children)
      else if (!eat(/\+/)) lists.length = Math.max(1, lists.length - (eat(/\^+/)?.[0].length ?? 0))
    }
    return all
  }
  const all = items()
  if (!done()) throw new SyntaxError()
  return all
}

/** Fills in the numbers for `$`, and the fields for `${1:name}`. */
const fill = (text: string, counters: Counter[]) => text.replace(/\\(.)|\$\{(?:\d+:?)?([^}]*)\}|\$#|(\$+)(?:@(\^*)(-?)(\d*))?/g, (_, escaped, field, digits, up, down, first) => {
  if (escaped) return escaped
  if (field !== undefined) return field || CARET
  if (!digits) return ''
  const counter = counters.at(-1)
  if (!counter) return '1'.padStart(digits.length, '0')
  const { index, times } = counter
  const outer = up ? counters.at(-1 - up.length) ?? counters[0] : counter
  const number = Number(first || 1) + (down ? times - 1 - index : index) + (outer === counter ? 0 : times * outer.index)
  return String(number).padStart(digits.length, '0')
})

/** What a nameless element is in these. */
const CHILD: Record<string, string> = { p: 'span', ul: 'li', ol: 'li', table: 'tr', thead: 'tr', tbody: 'tr', tfoot: 'tr', tr: 'td', colgroup: 'col', select: 'option', optgroup: 'option', audio: 'source', video: 'source', object: 'param', map: 'area' }

const LOREM = 'lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.'.split(' ')

/** Only text: no name, and nothing that would give it one. */
const isText = (element?: Element) => !!element && !element.name && !element.attributes

function htmlExpander({ html, ...table }: Abbreviations) {
  const snippets = new Map(Object.entries(html).flatMap(([names, snippet]) => names.split('|').map((name) => [name, snippet])))
  const inline = new Set(table.inlineElements.split(' '))
  const boolean = new Set(table.booleanAttributes.split(' '))

  const add = (attributes: Map<string, string>, name: string, value: string) => {
    const classes = name === 'class' && [attributes.get(name), value].filter((c) => c && c !== CARET).join(' ')
    attributes.set(name, classes || value)
  }
  const make = (item: Item, counters: Counter[]): Element[] => {
    if (item.times) return Array.from({ length: item.times }, (_, index) => {
      const made = make({ ...item, times: undefined }, [...counters, { index, times: item.times! }])
      if (item.group) made.forEach((element) => (element.repeated = true))
      else made[0].repeated = true
      return made
    }).flat()
    const children = item.children.flatMap((child) => make(child, counters))
    if (item.group) return children
    const filled = (text?: string) => text === undefined ? undefined : fill(text, counters)
    const element: Element = { name: filled(item.name), text: filled(item.text), children, repeated: false, empty: item.empty }
    if (item.attributes) {
      element.attributes = new Map()
      for (const attribute of item.attributes) {
        const name = fill(attribute.name, counters)
        const plain = name.replace(/\.$/, '')
        add(element.attributes, plain, filled(attribute.value) ?? (plain !== name || boolean.has(name.toLowerCase()) ? plain : CARET))
      }
    }
    // Only a text that says where can have something in it.
    if (!isText(element) || element.text!.includes(CARET)) return [element]
    element.children = []
    return [element, ...children]
  }

  /** `inside`: the snippets that this is in. Many have the name of the element that they make. */
  const resolve = (elements: Element[], inside: string[] = []): Element[] => elements.flatMap((element) => {
    const snippet = snippets.get(element.name!)
    const children = resolve(element.children, inside)
    if (!snippet || inside.includes(snippet)) return { ...element, children }
    const made = resolve(parse(snippet).flatMap((item) => make(item, [])), [...inside, snippet])
    for (const top of made) {
      if (element.attributes) {
        top.attributes ??= new Map()
        for (const [name, value] of element.attributes) add(top.attributes, name, value)
      }
      top.text = element.text ?? top.text
      top.empty ||= element.empty
      top.repeated ||= element.repeated
    }
    let deepest = made.at(-1)!
    while (deepest.children.length) deepest = deepest.children.at(-1)!
    deepest.children = children
    return made
  })

  const isInline = (element?: Element) => !!element && (element.name ? inline.has(element.name.toLowerCase()) : isText(element))
  const nameIn = (parent?: Element) => {
    const name = parent?.name?.toLowerCase() ?? ''
    return CHILD[name] ?? (inline.has(name) ? 'span' : 'div')
  }
  const find = (element: Element, name: RegExp): Element | undefined => {
    for (const child of element.children) {
      const found = name.test(child.name ?? '') ? child : find(child, name)
      if (found) return found
    }
  }
  const finish = (elements: Element[]) => {
    let words = 0
    const visit = (element: Element, parent?: Element) => {
      if (!element.name && element.attributes) element.name = nameIn(parent)
      const lorem = /^lorem[a-z]*(\d*)(?:-(\d+))?$/i.exec(element.name ?? '')
      if (lorem) {
        const least = Number(lorem[1]) || 30
        const count = least + Math.floor(Math.random() * Math.max(0, Number(lorem[2] ?? 0) - least + 1))
        // The next one goes on where this one ends.
        const text = Array.from({ length: count }, () => LOREM[words++ % LOREM.length]).join(' ')
        element.text = text.replace(/[,.]?$/, '.').replace(/(^|\. )[a-z]/g, (start) => start.toUpperCase())
        element.attributes = undefined
        element.name = element.repeated && parent ? nameIn(parent) : undefined
      }
      // What is in its label needs no id.
      const input = element.name === 'label' && find(element, /^(input|textarea)$/)
      if (input) for (const [{ attributes }, name] of [[element, 'for'], [input, 'id']] as const) if (attributes?.get(name) === CARET) attributes.delete(name)
      for (const child of element.children) visit(child, element)
    }
    for (const element of elements) visit(element)
    return elements
  }

  /** Whether it starts on a line of its own. */
  const breaks = (siblings: Element[], index: number, parent?: Element): boolean => {
    const [before, element, after] = [siblings[index - 1], siblings[index], siblings[index + 1]]
    if (parent ? isText(parent) && siblings.length === 1 : !index) return false
    if (!isInline(element) || isText(element) && (isText(before) || isText(after) || element.children.length)) return true
    if (before ? !isInline(before) : !siblings.every(isInline)) return true
    // Three in a row.
    if ([-2, -1, 0].some((from) => [0, 1, 2].every((i) => isInline(siblings[index + from + i])))) return true
    return element.children.some((_, i) => breaks(element.children, i, parent))
  }

  /** `newline`: with the indent of `elements`, and `after` with that of their parent. */
  const write = (elements: Element[], newline: string, parent?: Element, after = ''): string => elements.map((element, index) => {
    const { name, text, attributes, children } = element
    const onOwnLine = breaks(elements, index, parent)
    const inner = write(children, isText(element) || name === 'html' ? newline : `${newline}  `, element, newline)
    let content = text ?? (children.length ? '' : name === 'body' ? `${newline}  ${CARET}${newline}` : CARET)
    if (!children.length || !content.includes(CARET)) content += inner
    else {
      const at = content.indexOf(CARET)
      const rest = content.slice(at + 1)
      content = content.slice(0, at) + inner + (inner.includes('\n') ? rest.trimStart() : rest)
    }
    if (name) {
      const tag = [name, ...[...attributes ?? []].map(([key, value]) => `${key}="${value}"`)].join(' ')
      content = element.empty && !children.length && text === undefined ? `<${tag}>` : `<${tag}>${content}</${name}>`
    }
    if (!onOwnLine) return content
    return newline + content + (index === elements.length - 1 ? after : '')
  }).join('')

  return (abbreviation: string, indent = '') => write(finish(resolve(parse(abbreviation).flatMap((item) => make(item, [])))), `\n${indent}`)
}

// CSS

const sum = (n: number) => n * (n + 1) / 2
/** How well letters stand for a word: best at its start, and at the start of its parts. `partly`: may have other letters after those. */
function score(letters: string, word: string, partly: boolean) {
  if (letters === word) return 1
  if (letters[0] !== word[0] || !partly && letters.length > word.length) return 0
  const longest = Math.max(letters.length, word.length)
  let points = longest
  let count = 1
  for (let from = 1; count < letters.length; count++) {
    const at = word.indexOf(letters[count], from)
    if (at < 0 && !partly) return 0
    if (at < 0) break
    points += longest - (at > from && word[at - 1] === '-' ? count : at)
    from = at
  }
  return points * (count / longest) / (sum(longest) - sum(Math.abs(letters.length - word.length)))
}
/** The last one of the best. */
const bestOf = (letters: string, words: string[], partly = false) => {
  let [best, most] = ['', 0]
  for (const word of words) {
    const points = score(letters.toLowerCase(), word.toLowerCase(), partly)
    if (points === 1) return word
    if (points && points >= most) [best, most] = [word, points]
  }
  return best
}

const UNITS: Record<string, string> = { e: 'em', p: '%', x: 'ex', r: 'rem' }
const ANYWHERE = ['auto', 'inherit', 'unset', 'none']

/** `#f` is `#fff`, and `#0.5` is black, half transparent. */
function color(hex: string, alpha?: string) {
  if (hex === 't') [hex, alpha] = ['', alpha ?? '.0']
  const all = hex.length < 3 ? (hex || '0').repeat(6) : hex.length === 3 ? hex.replace(/./g, '$&$&') : hex.repeat(2)
  const parts = [0, 2, 4].map((at) => all.slice(at, at + 2).toLowerCase())
  const opacity = alpha ? Number(alpha === '.' ? 1 : alpha) : 1
  if (opacity === 1) return `#${parts.every((p) => p[0] === p[1]) ? parts.map((p) => p[0]).join('') : parts.join('')}`
  const numbers = parts.map((p) => parseInt(p, 16))
  return !opacity && !numbers.some(Boolean) ? 'transparent' : `rgba(${numbers.join(', ')}, ${opacity})`
}

type Value = { text: string; kind?: 'word' | 'call' | 'number' }

/** `10-20` are two numbers, and `10--20` too, of which one is below 0. */
function* values(source: string, inCall = false): Generator<Value> {
  const { eat, done } = reader(source)
  for (let found; !done();) {
    if ((found = eat(/--[a-z][\w-]*/i))) yield { text: inCall ? found[0] : `var(${found[0]})` }
    else if ((found = eat(/(-?(?:\d+\.?\d*|\.\d+))(%|[a-z_]*)/i))) {
      yield { text: found[0], kind: 'number' }
      if (!found[2]) eat(/[-:]/)
    } else if ((found = eat(/#([\da-f]+|t|)(\.\d*)?/i))) {
      yield { text: color(found[1], found[2]) }
      eat(/[-:]/)
    } else if ((found = eat(/([a-z]\w*)\(([^()]*)\)/i))) yield { text: `${found[1]}(${[...values(found[2], true)].map((v) => v.text).join(' ')})`, kind: 'call' }
    else if ((found = eat(inCall ? /[a-z][\w-]*/i : /[a-z_%/]+/i))) yield { text: found[0], kind: 'word' }
    else if (!eat(/[-:]/)) throw new SyntaxError()
  }
}

function cssExpander(table: Abbreviations) {
  const unitless = table.unitless.split(' ')
  const keys = Object.keys(table.css)
  /** `words`: what an abbreviation can stand for in its values. */
  const snippets = new Map(Object.entries(table.css).map(([key, snippet]) => {
    const [property, ...rest] = snippet.split(':')
    // Fields are inserted with their names.
    const values = rest.join(':').replace(/\$\{\d+:?([^}]*)\}/g, (_, name) => name || CARET).trim().split('|')
    return [key, { property, values, words: values.flatMap((v) => v.match(/"[^"]*"|[\w-]+\([^)]*\)|[^\s,]+/g) ?? []) }]
  }))
  const all = [...snippets.values()]
  type Snippet = typeof snippets extends Map<string, infer S> ? S : never

  const wordFor = (letters: string, snippet: Snippet) => {
    // Those of `font-family` also fit in `font`. Such parts come next.
    const later = all.slice(all.indexOf(snippet) + 1)
    const end = later.findIndex(({ property }) => !property.startsWith(`${snippet.property}-`))
    for (const words of [snippet.words, ...later.slice(0, end).map((part) => part.words), ANYWHERE]) {
      const names = words.map((word) => word.replace(/\(.*/, ''))
      const best = bestOf(letters, names)
      if (best) return words[names.lastIndexOf(best)]
    }
  }

  const declaration = (source: string) => {
    const important = source.includes('!')
    // `lg` can be written as a function.
    const [, name, rest] = /^([a-z_]*)(.*)$/i.exec(source.replaceAll('!', '').replace(/^lg(?=\()/, 'lg:lg'))!
    if (!name) throw new SyntaxError()
    let given = [...values(rest)]
    const key = bestOf(name, keys, true)
    let snippet = snippets.get(key)
    // In `dib`, `d` is the property, and `ib` its value.
    let at = 0
    const other = [...name].findIndex((letter) => !(at = key.indexOf(letter, at) + 1))
    if (other >= 0) {
      const word = snippet && !given.length && wordFor(name.slice(other), snippet)
      if (word) given = [{ text: word }]
      else snippet = undefined
    }
    const property = snippet?.property ?? name
    const value = !given.length ? snippet?.values[0] || CARET : given.map(({ text, kind }) => {
      if (kind === 'number') {
        const [, number, unit] = /^([-\d.]+)(.*)$/.exec(text)!
        return Number(Number(number).toFixed(4)) + (UNITS[unit] ?? (unit || (!Number(number) || unitless.includes(property) ? '' : number.includes('.') ? 'em' : 'px')))
      }
      if (!kind || !snippet) return text
      const [word, args] = text.split(/[()]/)
      const known = wordFor(word, snippet)
      if (kind === 'word') return known ?? text
      if (!known?.endsWith(')')) return text
      const [call, usual] = known.split(/[()]/)
      return `${call}(${[...args ? [args] : [], ...usual.split(', ').slice(args ? 1 : 0)].join(', ')})`
    }).join(' ')
    return `${property}: ${value}${important ? ' !important' : ''};`
  }
  return (abbreviation: string, indent = '') => abbreviation.split('+').filter(Boolean).map(declaration).join(`\n${indent}`)
}

/** Both throw at what is no abbreviation. */
export const emmet = (table: Abbreviations) => ({ html: htmlExpander(table), css: cssExpander(table) })
