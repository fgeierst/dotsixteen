// Suggestions while typing, and Emmet on Tab. Loaded when an editor is first focused,
// so it must not import code that the app itself uses: that would split the app bundle.
import expand, { extract } from 'emmet'
import * as names from 'virtual:names'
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

/** From the table. Not `table[name]`: names are typed, and may be `constructor`. */
const from = (table: Record<string, string>, name: string) => (Object.hasOwn(table, name) ? table[name].split(' ') : [])

/** Only the first few are shown, so what is used most comes first. */
const COMMON = 'class id style hidden title role tabindex aria-label aria-labelledby aria-describedby aria-hidden aria-expanded aria-controls aria-live aria-current'
const attributes = once(() => [...COMMON.split(' '), ...names.attributes.split(' '), 'data-', ...Object.getOwnPropertyNames(HTMLElement.prototype).filter((n) => n.startsWith('on'))])

/** Alone, these are no value, but they are part of one. */
const PARTS = /^(safe|unsafe|span|inset|fill|mandatory|proximity|min-content|max-content)$/
const isProperty = (name: string) => CSS.supports(name, 'inherit')
/** What the browser accepts for a property. */
function* cssValues(property: string): Generator<string> {
  // Descriptors such as `font-display` cannot be asked for.
  const ask = isProperty(property) && property !== 'font'
  for (const value of from(names.propertyValues, property)) if (!ask || value.endsWith(')') || PARTS.test(value) || CSS.supports(property, value)) yield value
  if (property === 'font') yield* cssValues('font-family')
  if (property.startsWith('--') || names.colorProperties.split(' ').includes(property)) yield* names.colors.split(' ')
  yield* ['inherit', 'initial', 'unset', 'revert', 'var()', 'calc()']
}
/** Those with an argument come with parentheses. */
const pseudos = (list: string, colons: string) => list.split(' ').flatMap((name) => {
  const known = (rest: string) => CSS.supports(`selector(${colons}${name}${rest})`)
  return [...known('') ? [name] : [], ...known('(a)') || known('(1)') ? [`${name}()`] : []]
})
const pseudoClasses = once(() => pseudos(names.pseudoClasses, ':'))
const pseudoElements = once(() => pseudos(names.pseudoElements, '::'))

/** What matches in all three panes, so that classes and ids complete across languages. */
function* inDot(pattern: RegExp) {
  const words = new Set<string>()
  for (const area of document.querySelectorAll<HTMLTextAreaElement>('.code textarea')) {
    for (const [word] of area.value.matchAll(pattern)) words.add(word)
  }
  yield* words
}
const dotWords = () => inDot(/[a-z_$][\w$-]{2,}/gi)
/** Where they are set: in CSS, or as a string in JS. */
const customProperties = () => inDot(/(?<![\w!-])--[\w-]+(?=\s*[:'"`])/g)

type Suggestions = { start: number; words: Iterable<string>[]; property?: boolean }

/** What can stand at the caret, best source first. */
function suggest(value: string, caret: number, language: Language): Suggestions | null {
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
  // `const audio = new AudioContext()`: the browser knows what that has.
  const made = member[1] && new RegExp(`(?<![\\w$.])${member[1].replaceAll('$', '\\$')}\\s*=\\s*new\\s+(\\w+)`).exec(value)
  const type = made && Object.getOwnPropertyDescriptor(window, made[1])?.value?.prototype
  return { start, words: type ? [membersOf(type).sort()] : [dotWords(), jsMembers()] }
}

/** Marks where the caret goes; not a character anyone types. */
const CARET = '\u0001'

/** The Emmet abbreviation that ends at the caret, expanded. */
function emmet(value: string, caret: number, language: Language): { start: number; text: string } | null {
  if (language === 'js') return null
  const lineStart = value.lastIndexOf('\n', caret - 1) + 1
  const line = value.slice(lineStart, caret)
  const type = language === 'html' ? 'markup' : 'stylesheet'
  const found = extract(line, line.length, { type })
  if (!found) return null
  const { abbreviation } = found
  if (language === 'html') {
    // Inside a tag, or a plain word in a sentence.
    if (value.lastIndexOf('<', caret - 1) > value.lastIndexOf('>', caret - 1)) return null
    if (!/^!+$|[\w\])}*][.#>*+:[{]|^[.#]\w|[\]})]$/.test(abbreviation) && !TAGS.includes(abbreviation) && abbreviation !== 'btn') return null
  } else {
    const inRule = value.lastIndexOf('{', caret - 1) > value.lastIndexOf('}', caret - 1)
    if (!inRule || !/(^|[;{])\s*$/.test(line.slice(0, found.start))) return null
  }
  try {
    const text = expand(abbreviation, {
      type,
      options: {
        'output.indent': '  ',
        'output.baseIndent': /^\s*/.exec(line)![0],
        'output.field': (_, placeholder) => placeholder || CARET,
      },
    })
    if (language === 'css' && !CSS.supports(text.split(':')[0], 'inherit')) return null
    return text === abbreviation ? null : { start: lineStart + found.start, text }
  } catch {
    return null // Not an abbreviation after all.
  }
}

type LoadTypeScript = () => Promise<typeof import('./typescript')>
/** Whether TypeScript is turned on: for all others, not even its small part loads. */
const wantsTypes = () => {
  try {
    return !!localStorage.getItem('typescript')
  } catch {
    return false // Storage is blocked.
  }
}

let lists = 0

export function addCompletion(area: HTMLTextAreaElement, language: Language, replace: typeof Replace, rectAt: (offset: number) => DOMRect | null, loadTypeScript: LoadTypeScript) {
  // In the top layer, so that no pane clips it. Focus stays in the textarea; the
  // active option is conveyed with aria-activedescendant (the ARIA listbox pattern).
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
  let typed = 0
  let asked = 0

  /** The names above are there at once. Those with types join them when they arrive, if the same word is still being typed. */
  const askTypes = async (text: string, caret: number, start: number) => {
    const mine = ++asked
    if (!wantsTypes()) return
    // Without them the list is as good as before, so an error is no news.
    const names = await loadTypeScript().then((ts) => ts.namesAt(text, caret)).catch(() => [])
    if (!names.length || mine !== asked || wordStart !== start) return
    words = [names, ...words]
    // What was chosen with the arrow keys stays chosen.
    const chosen = active ? options[active] : undefined
    update()
    const index = chosen ? options.indexOf(chosen) : -1
    if (index > 0) activate(index)
  }

  const close = () => {
    wordStart = -1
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
    document.ariaNotify(`${word} inserted`)
  }

  const place = (rect: DOMRect) => {
    list.style.maxHeight = ''
    // Zoomed in, neither side may have room for all of it. Then it scrolls, on the larger side.
    const below = innerHeight - rect.bottom
    const above = list.offsetHeight > below && rect.top > below
    const height = Math.min(list.offsetHeight, above ? rect.top : below)
    list.style.maxHeight = `${height}px`
    list.style.left = `${Math.max(0, Math.min(rect.left, innerWidth - list.offsetWidth))}px`
    list.style.top = `${above ? rect.top - height : rect.bottom}px`
  }

  const update = () => {
    const { selectionStart: caret, selectionEnd, value } = area
    current = caret === selectionEnd ? suggest(value, caret, language) : null
    if (!current || (caret - current.start < MIN_PREFIX && !(language === 'js' && value[current.start - 1] === '.' && caret > current.start))) return close()
    // Collect once per word; the later letters only narrow it down.
    if (current.start !== wordStart) {
      words = current.words.map((w) => [...w])
      wordStart = current.start
      if (language === 'js') void askTypes(value, caret, wordStart)
    }
    const prefix = value.slice(current.start, caret)
    const lower = prefix.toLowerCase()
    const found = new Set<string>()
    for (const source of words) for (const word of source) {
      // The first letter's case counts: `li` does not mean `LinearAccelerationSensor`.
      if (word !== prefix && word[0] === prefix[0] && word.toLowerCase().startsWith(lower)) found.add(word)
      if (found.size === MAX) break
    }
    const rect = found.size ? rectAt(current.start) : null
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
    if (!wasOpen) list.showPopover()
    area.setAttribute('aria-controls', list.id)
    place(rect)
    activate(0)
  }

  area.addEventListener('input', (e) => {
    // Only while typing words, not after a paste, undo or an edit of ours.
    const { inputType, data } = e as InputEvent
    typed = performance.now()
    if (inputType === 'deleteContentBackward' ? options.length : inputType === 'insertText' && /[\w$.-]/.test(data ?? '')) update()
    else close()
  })
  // This runs once the editor has had the focus, so the first name is likely to follow soon.
  if (language === 'js' && wantsTypes()) loadTypeScript().then((ts) => ts.warmUp()).catch(() => {})
  area.addEventListener('blur', close)
  // The caret goes elsewhere, and the suggestions are for where it was.
  area.addEventListener('pointerdown', close)
  // Capture: these keys are ours before the editor's own handlers see them.
  area.addEventListener('keydown', (e) => {
    if (e.isComposing || e.key === 'Shift') return
    const wasEscaped = escaped
    escaped = e.key === 'Escape'
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey
    if (e.key === 'Tab' && plain && !wasEscaped && area.selectionStart === area.selectionEnd) {
      if (options.length) accept(active)
      else {
        const { value, selectionStart: caret } = area
        const result = emmet(value, caret, language)
        if (!result) return
        const at = result.text.indexOf(CARET)
        const text = result.text.replaceAll(CARET, '')
        replace(area, result.start, caret, text, result.start + (at < 0 ? text.length : at))
        const lines = text.split('\n').length
        document.ariaNotify(`Expanded to ${lines > 1 ? `${lines} lines` : text.trim()}`)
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
  document.addEventListener('scroll', (e) => {
    if (e.target === list || !options.length) return
    // On a line longer than the editor, every letter scrolls. Then the list follows.
    const rect = performance.now() - typed < 100 ? rectAt(current!.start) : null
    if (rect) place(rect)
    else close()
  }, { capture: true, passive: true })
  // Pressing must not take the focus, and with it the list, away.
  list.addEventListener('mousedown', (e) => e.preventDefault())
  // Click: voice control and screen readers send nothing else.
  list.addEventListener('click', (e) => {
    const index = [...list.children].indexOf(e.target as Element)
    if (index >= 0) accept(index)
  })
}
