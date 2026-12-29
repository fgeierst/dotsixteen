// Suggestions while typing, and Emmet on Tab. Loaded when an editor is first focused,
// so it must not import code that the app itself uses: that would split the app bundle.
import abbreviations from 'virtual:abbreviations'
import * as names from 'virtual:names'
import { CARET, emmet, extract } from './emmet'
import { from, styleLists, takesAnyName, valuesOf } from './list'
export { addArrows } from './arrows'
export { type } from './type'
import type { replace as Replace, Language } from './keys'

const MAX = 8
const MIN_PREFIX = 2

// The browser lists its CSS properties and JS objects. For the rest there is a table: it proposes, the browser decides.
const TAGS = Object.keys(names.tags)
const KEYWORDS = 'async await break case catch class const continue debugger default delete else export extends false finally for function if import instanceof let new null return static super switch this throw true try typeof undefined void while yield'.split(' ')

const once = <T>(make: () => T) => {
  let value: T | undefined
  return () => (value ??= make())
}
const cssProperties = once(() => {
  const names = new Set<string>()
  for (const key in document.documentElement.style) {
    const name = key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
    if (!/^(-|webkit)/.test(name) && CSS.supports(name, 'inherit')) names.add(name)
  }
  return [...names].sort()
})
/** The names in JS, such as `backgroundColor`, without the old ones that start with `webkit`. */
const styleNames = once(() => {
  const names: string[] = []
  for (const key in document.documentElement.style) if (/^(?!webkit)[a-z][A-Za-z]*$/.test(key)) names.push(key)
  return names
})
const jsGlobals = once(() => [...KEYWORDS, ...Object.getOwnPropertyNames(window).filter((n) => /^[a-zA-Z]\w+$/.test(n)).sort()])
const membersOf = (object: object | null) => {
  const names: string[] = []
  for (let o = object; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) names.push(...Object.getOwnPropertyNames(o))
  return names.filter((n) => /^[a-z]\w*$/i.test(n) && n !== 'constructor')
}
/** What a value of unknown type may have: the members of the types dots use most. */
const jsMembers = once(() => {
  const types = [Document, HTMLInputElement, HTMLCanvasElement, CanvasRenderingContext2D, DOMTokenList, CSSStyleDeclaration, KeyboardEvent, PointerEvent, IntersectionObserverEntry, Response, Array, String, Map, Set, Promise, Number, Date]
  return [...new Set(types.flatMap((t) => membersOf(t.prototype)))].sort()
})

/** Only the first few are shown, so what is used most comes first. */
const COMMON = 'class id style hidden title role tabindex aria-label aria-labelledby aria-describedby aria-hidden aria-expanded aria-controls aria-live aria-current'
const attributes = once(() => [...COMMON.split(' '), ...names.attributes.split(' '), 'data-', ...Object.getOwnPropertyNames(HTMLElement.prototype).filter((n) => n.startsWith('on'))])

const isProperty = (name: string) => CSS.supports(name, 'inherit')
/** What the browser accepts for a property. */
function* cssValues(property: string): Generator<string> {
  yield* valuesOf(property)
  if (property === 'font') yield* valuesOf('font-family')
  // In a shadow, the color is only a part.
  const hasColor = ['red', '0 0 red'].some((color) => CSS.supports(property, color)) && !takesAnyName(property)
  if (hasColor || property.startsWith('--')) yield* names.colors.split(' ')
  yield* ['inherit', 'initial', 'unset', 'revert', 'var()', 'calc()']
}
/** Those with an argument come with parentheses. */
const pseudos = (list: string, colons: string) => list.split(' ').flatMap((name) => {
  const known = (rest: string) => CSS.supports(`selector(${colons}${name}${rest})`)
  return [...known('') ? [name] : [], ...known('(a)') || known('(1)') ? [`${name}()`] : []]
})
const pseudoClasses = once(() => pseudos(names.pseudoClasses, ':'))
const pseudoElements = once(() => pseudos(names.pseudoElements, '::'))

type TextOf = (language: Language) => string
/** What matches in all editors of the dot with code, so that classes and ids complete across languages. */
function* inDot(textOf: TextOf, pattern: RegExp) {
  const words = new Set<string>()
  for (const language of ['html', 'css', 'js'] as const) {
    for (const [word] of textOf(language).matchAll(pattern)) words.add(word)
  }
  yield* words
}

type Suggestions = { start: number; words: Iterable<string>[]; property?: boolean }

/** What can stand at the caret, best source first. */
function suggest(value: string, caret: number, language: Language, textOf: TextOf): Suggestions | null {
  const dotWords = () => inDot(textOf, /[a-z_$][\w$-]{2,}/gi)
  /** Where they are set: in CSS, or as a string in JS. */
  const customProperties = () => inDot(textOf, /(?<![\w!-])--[\w-]+(?=\s*[:'"`])/g)
  const line = value.slice(value.lastIndexOf('\n', caret - 1) + 1, caret)
  const prefix = (language === 'js' ? /[\w$]*$/ : /[\w-]*$/).exec(line)![0]
  const start = caret - prefix.length
  const before = line.slice(0, line.length - prefix.length)
  // In the middle of a word, or at a number.
  if (/[\w$-]/.test(value[caret] ?? '') || /^\d/.test(prefix)) return null

  if (language === 'html') {
    const open = value.lastIndexOf('<', caret - 1)
    if (open < value.lastIndexOf('>', caret - 1) || open < 0) return null
    if (/<\/?$/.test(before)) return { start, words: [TAGS] }
    const inTag = value.slice(open, start)
    const tag = /^<([\w-]+)/.exec(inTag)?.[1].toLowerCase()
    if (!tag) return null
    // Only from the start of a name: from every letter of a long inlined image, this would take minutes.
    const attribute = /(?<![\w:-])([\w:-]+)\s*=\s*("[^"]*|'[^']*|[^\s"'>]*)$/.exec(inTag)?.[1].toLowerCase()
    if (attribute) {
      const known = from(names.attributeValues, `${tag} ${attribute}`)
      return { start, words: [known.length ? known : from(names.attributeValues, attribute), dotWords()] }
    }
    return /\s$/.test(inTag) ? { start, words: [from(names.tags, tag), attributes()] } : null
  }
  if (language === 'css') {
    if (value.lastIndexOf('/*', caret) > value.lastIndexOf('*/', caret)) return null
    const inRule = value.lastIndexOf('{', caret - 1) > value.lastIndexOf('}', caret - 1)
    const custom = prefix.startsWith('--')
    if (inRule && /(^|[;{])\s*$/.test(before)) return { start, words: [custom ? customProperties() : cssProperties()], property: true }
    if (custom) return { start, words: [customProperties()] }
    const statement = value.slice(Math.max(...[';', '{', '}'].map((end) => value.lastIndexOf(end, start - 1) + 1)), start).replace(/^.*\*\//s, '')
    if (/^\s*@$/.test(statement)) return { start, words: [names.atRules.split(' ')] }
    // `a:hover` looks like `color:red`, except that `a` is no property.
    const property = /^\s*([\w-]+)\s*:/.exec(statement)?.[1].toLowerCase()
    if (property && (isProperty(property) || Object.hasOwn(names.propertyValues, property))) {
      const quoted = (statement.split(/["']/).length - 1) % 2 === 1
      return { start, words: quoted ? [dotWords()] : [cssValues(property), dotWords()] }
    }
    if (/:$/.test(before)) return { start, words: [/::$/.test(before) ? pseudoElements() : pseudoClasses()] }
    return { start, words: [dotWords()] }
  }
  if (/\/\/|^\s*\*/.test(before)) return null
  const member = /([\w$]*)\??\.$/.exec(before)
  if (!member) return { start, words: [dotWords(), jsGlobals()] }
  const known = Object.getOwnPropertyDescriptor(window, member[1])
  // Reading `value` runs no getter. `document` and the like are getters, but safe ones.
  const object = known?.value ?? (/^(document|navigator|localStorage|performance|history|location)$/.test(member[1]) ? window[member[1] as 'document'] : null)
  if (object) return { start, words: [membersOf(object).sort()] }
  return { start, words: [dotWords(), jsMembers()] }
}

const expander = once(() => emmet(abbreviations))

/** The Emmet abbreviation that ends at the caret, expanded. */
function expand(value: string, caret: number, language: Language): { start: number; text: string } | null {
  if (language !== 'html' && language !== 'css') return null
  const lineStart = value.lastIndexOf('\n', caret - 1) + 1
  const line = value.slice(lineStart, caret)
  const abbreviation = extract(line, language === 'html')
  if (!abbreviation) return null
  const start = line.length - abbreviation.length
  if (language === 'html') {
    // Inside a tag, or a plain word in a sentence.
    if (value.lastIndexOf('<', caret - 1) > value.lastIndexOf('>', caret - 1)) return null
    if (!/^!+$|[\w\])}*][.#>*+:[{]|^[.#]\w|[\]})]$/.test(abbreviation) && !TAGS.includes(abbreviation) && abbreviation !== 'btn') return null
  } else {
    const inRule = value.lastIndexOf('{', caret - 1) > value.lastIndexOf('}', caret - 1)
    if (!inRule || !/(^|[;{])\s*$/.test(line.slice(0, start))) return null
  }
  try {
    const text = expander()[language](abbreviation, /^\s*/.exec(line)![0])
    if (language === 'css' && !text.split('\n').every((line) => isProperty(line.split(':')[0].trim()))) return null
    return text === abbreviation ? null : { start: lineStart + start, text }
  } catch {
    return null // Not an abbreviation after all.
  }
}

/** The members of what stands before the dot, by its type. None if that is not known. See src/types. */
export type MembersAt = (at: { js: string; offset: number; html: string }) => Promise<string[]>

let lists = 0

/** What the editor lends, because this must not import it. */
type Tools = { replace: typeof Replace; announce: (message: string) => void; rectAt: (offset: number) => DOMRect | null; membersAt?: MembersAt; textOf: TextOf }

export function addCompletion(area: HTMLTextAreaElement, language: Language, { replace, announce, rectAt, membersAt, textOf }: Tools) {
  // In the top layer, so that no pane clips it. Focus stays in the textarea; the
  // active option is conveyed with aria-activedescendant (the ARIA listbox pattern).
  styleLists(area.getRootNode() as Document | ShadowRoot)
  const list = document.createElement('div')
  list.id = `suggestions-${lists++}`
  list.className = 'code-suggestions'
  list.role = 'listbox'
  list.ariaLabel = 'Suggestions'
  list.popover = 'manual'
  list.tabIndex = -1 // Browsers let Tab stop at what scrolls.
  area.after(list)
  area.setAttribute('aria-autocomplete', 'list')

  let options: string[] = []
  let active = 0
  let current: Suggestions | null = null
  let words: Iterable<string>[] = []
  let wordStart = -1
  let escaped = false
  /** With Ctrl Space: then also before the first letters. */
  let asked = false
  /** By type, for what follows this text. */
  let typed: { before: string; names: string[] } | undefined

  /** Asked at the dot, so that the answer is there at the first letter. Until then, and without one, there are the names above. */
  const askTypes = async (js: string, offset: number, start: number) => {
    const before = js.slice(0, start)
    if (typed?.before === before) return
    const mine = (typed = { before, names: [] as string[] })
    const html = textOf('html')
    try {
      const names = (await membersAt?.({ js, offset, html })) ?? []
      // The types have no table of the CSS properties, because the browser lists them.
      mine.names = names.includes('setProperty') ? [...names, ...styleNames()].sort() : names
    } catch {
      if (mine === typed) typed = undefined // Did not load. The next letter asks again.
      return
    }
    if (mine !== typed || wordStart !== start || !mine.names.length) return
    // What was chosen with the arrow keys stays chosen.
    const chosen = active ? options[active] : undefined
    update()
    const index = chosen ? options.indexOf(chosen) : -1
    if (index > 0) activate(index)
  }

  const close = () => {
    wordStart = -1
    asked = false
    if (!options.length) return
    options = []
    list.hidePopover()
    area.removeAttribute('aria-activedescendant')
    area.removeAttribute('aria-controls')
  }
  const activate = (index: number) => {
    list.children[active]?.setAttribute('aria-selected', 'false')
    active = (index + options.length) % options.length
    const option = list.children[active]
    option.setAttribute('aria-selected', 'true')
    option.scrollIntoView({ block: 'nearest' })
    // Not again for the same one: it would be read out again, after every letter.
    if (area.getAttribute('aria-activedescendant') !== option.id) area.setAttribute('aria-activedescendant', option.id)
  }
  const accept = (index: number) => {
    const { selectionStart: caret, value } = area
    const word = value[caret] === '(' ? options[index].replace('()', '') : options[index]
    const start = current!.start
    // A property comes with its punctuation, unless that is there already.
    const rest = value.slice(caret, value.indexOf('\n', caret) < 0 ? undefined : value.indexOf('\n', caret))
    const punctuate = current!.property && !rest.trim()
    close()
    replace(area, start, caret, punctuate ? `${word}: ;` : word, start + word.length + (punctuate ? 2 : word.endsWith(')') ? -1 : 0))
    close() // The insertion itself must not open the list again.
    announce(`${word} inserted`)
  }

  /** Lies on the word. The list is anchored to it, and the browser does the rest. */
  const word = document.createElement('span')
  word.className = 'word'
  const root = area.parentElement!
  root.append(word)
  const place = (rect: DOMRect) => {
    const from = root.getBoundingClientRect()
    word.style.cssText = `left: ${rect.left - from.left}px; top: ${rect.top - from.top}px; width: ${rect.width}px`
  }

  /** Where the next character will be, at the end of a line: after the last one, or where an empty line starts. */
  const endOf = (value: string, at: number) => {
    const row = value.slice(0, at).split('\n').length - 1
    const lines = root.querySelector<HTMLElement>('.code-lines')!
    const last = /[^\n]$/.test(value.slice(0, at)) && rectAt(at - 1)
    const { left, right, top, height } = last || lines.children[row - Number(lines.dataset.first)]?.getBoundingClientRect() || new DOMRect()
    return new DOMRect(last ? right : left, top, 0, height)
  }

  const update = () => {
    const { selectionStart: caret, selectionEnd, value } = area
    current = caret === selectionEnd ? suggest(value, caret, language, textOf) : null
    const member = !!current && language === 'js' && value[current.start - 1] === '.'
    if (member) void askTypes(value, caret, current!.start)
    if (!current || !asked && caret - current.start < (member ? 1 : MIN_PREFIX)) return close()
    // Collect once per word; the later letters only narrow it down.
    if (current.start !== wordStart) words = current.words.map((w) => [...w])
    wordStart = current.start
    const prefix = value.slice(current.start, caret)
    const lower = prefix.toLowerCase()
    // The first letter's case counts: `li` does not mean `LinearAccelerationSensor`.
    const fits = (word: string) => (!prefix || word[0] === prefix[0]) && word.toLowerCase().startsWith(lower)
    // With a type that has such a name, all other names are wrong.
    const known = member ? typed!.names.filter(fits) : []
    const found = new Set<string>()
    for (const source of known.length ? [known] : words) for (const word of source) {
      if (word !== prefix && fits(word)) found.add(word)
      if (found.size === MAX) break
    }
    const rect = found.size ? rectAt(current.start) ?? endOf(value, current.start) : null
    if (!rect) {
      const start = wordStart
      close()
      wordStart = start
      return
    }
    const wasOpen = options.length > 0
    options = [...found]
    const before = new Map([...list.children].map((option) => [option.id, option as HTMLElement]))
    list.replaceChildren(...options.map((word) => {
      // Named by its word, so that the same id is always the same suggestion.
      const id = `${list.id}-${word}`
      const known = before.get(id)
      if (known) {
        known.ariaSelected = 'false'
        return known
      }
      const option = document.createElement('div')
      option.role = 'option'
      option.id = id
      option.textContent = word
      option.ariaSelected = 'false'
      return option
    }))
    list.style.setProperty('--least', String(Math.min(3, options.length)))
    if (!wasOpen) list.showPopover()
    area.setAttribute('aria-controls', list.id)
    place(rect)
    activate(0)
  }

  area.addEventListener('input', (e) => {
    // Only while typing words, not after a paste, undo or an edit of ours.
    const { inputType, data } = e as InputEvent
    if (inputType === 'deleteContentBackward' ? options.length : inputType === 'insertText' && /[\w$.-]/.test(data ?? '')) update()
    else close()
  })
  // Loads the types. This runs once the editor has had the focus, so the first dot is likely to follow soon.
  if (language === 'js') membersAt?.({ js: 'document.', offset: 9, html: '' }).catch(() => {})
  area.addEventListener('blur', close)
  // The caret goes elsewhere, and the suggestions are for where it was.
  area.addEventListener('pointerdown', close)
  // Capture: these keys are ours before the editor's own handlers see them.
  area.addEventListener('keydown', (e) => {
    if (e.isComposing || e.key === 'Shift') return
    const wasEscaped = escaped
    escaped = e.key === 'Escape'
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey
    if (e.key === ' ' && e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      close()
      asked = !area.readOnly
      if (asked) update()
      // Without a word, the key would seem to be broken.
      if (!options.length) announce('No suggestions here')
    } else if (e.key === 'Enter' && plain && options.length) accept(active)
    else if (e.key === 'Tab' && plain && !wasEscaped && area.selectionStart === area.selectionEnd) {
      if (options.length) accept(active)
      else {
        const { value, selectionStart: caret } = area
        const result = expand(value, caret, language)
        if (!result) return
        const at = result.text.indexOf(CARET)
        const text = result.text.replaceAll(CARET, '')
        replace(area, result.start, caret, text, result.start + (at < 0 ? text.length : at))
        const lines = text.split('\n').length
        announce(`Expanded to ${lines > 1 ? `${lines} lines` : text.trim()}`)
      }
    } else if (options.length && plain && e.key === 'ArrowDown') activate(active + 1)
    else if (options.length && plain && e.key === 'ArrowUp') activate(active - 1)
    else {
      // Escape also lets the next Tab leave the editor, as the hint promises.
      if (!/^(.|Backspace)$/.test(e.key) || !plain && !e.shiftKey) close()
      return
    }
    e.preventDefault()
  }, true)
  // Pressing must not take the focus, and with it the list, away.
  list.addEventListener('mousedown', (e) => e.preventDefault())
  // Click: voice control and screen readers send nothing else.
  list.addEventListener('click', (e) => {
    const index = [...list.children].indexOf(e.target as Element)
    if (index >= 0) accept(index)
  })
}
