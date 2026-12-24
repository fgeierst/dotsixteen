// Suggestions while typing, and Emmet on Tab. Loaded when an editor is first focused,
// so it must not import code that the app itself uses: that would split the app bundle.
import expand, { extract } from 'emmet'
import type { replace as Replace, Language } from './keys'

const MAX = 8
const MIN_PREFIX = 2

// HTML has no API that lists these. Everything else we ask the browser.
const TAGS = 'a abbr address article aside audio blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p picture pre progress q s samp script search section select slot small source span strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr track u ul var video'.split(' ')
const ATTRIBUTES = 'action alt aria-controls aria-describedby aria-expanded aria-hidden aria-label aria-labelledby aria-live autocomplete autofocus checked class colspan content contenteditable controls data- datetime disabled download draggable for form height hidden href id inert lang list loading max maxlength method min minlength multiple name novalidate open pattern placeholder popover popovertarget readonly rel required role rows rowspan sandbox selected sizes spellcheck src srcdoc srcset step style tabindex target title type value width'.split(' ')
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
  const types = [Document, HTMLInputElement, HTMLCanvasElement, CanvasRenderingContext2D, DOMTokenList, CSSStyleDeclaration, KeyboardEvent, PointerEvent, Response, Array, String, Map, Set, Promise, Number, Date]
  return [...new Set(types.flatMap((t) => membersOf(t.prototype)))].sort()
})

/** The words in all three panes, so that classes and ids complete across languages. */
const dotWords = () => {
  const words = new Set<string>()
  for (const area of document.querySelectorAll<HTMLTextAreaElement>('.code textarea')) {
    for (const [word] of area.value.matchAll(/[a-z_$][\w$-]{2,}/gi)) words.add(word)
  }
  return words
}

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
    const tag = value.slice(open, start)
    const quoted = (tag.split('"').length - 1) % 2 === 1
    return quoted ? { start, words: [dotWords()] } : /\s$/.test(tag) ? { start, words: [ATTRIBUTES] } : null
  }
  if (language === 'css') {
    if (value.lastIndexOf('/*', caret) > value.lastIndexOf('*/', caret)) return null
    const inRule = value.lastIndexOf('{', caret - 1) > value.lastIndexOf('}', caret - 1)
    if (inRule && /(^|[;{])\s*$/.test(before)) return { start, words: [cssProperties()], property: true }
    return { start, words: [dotWords()] }
  }
  if (/\/\/|^\s*\*/.test(before)) return null
  const member = /([\w$]*)\??\.$/.exec(before)
  if (!member) return { start, words: [dotWords(), jsGlobals()] }
  const known = Object.getOwnPropertyDescriptor(window, member[1])
  // Reading `value` runs no getter. `document` and the like are getters, but safe ones.
  const object = known?.value ?? (/^(document|navigator|localStorage|performance|history|location)$/.test(member[1]) ? window[member[1] as 'document'] : null)
  return { start, words: object ? [membersOf(object).sort()] : [dotWords(), jsMembers()] }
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

/** People who listen to the code, or dictate it, may not want a list that opens by itself and takes the arrow keys. */
const opensByItself = () => {
  try {
    return localStorage.getItem('suggestions') !== 'asked'
  } catch {
    return true // Storage is blocked.
  }
}

let lists = 0

export function addCompletion(area: HTMLTextAreaElement, language: Language, replace: typeof Replace, rectAt: (offset: number) => DOMRect | null) {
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
  /** With Ctrl Space. Then Enter accepts too, because the list did not come between typing and a new line. */
  let asked = false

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
    const word = options[index]
    const start = current!.start
    // A property comes with its punctuation, unless that is there already.
    const rest = value.slice(caret, value.indexOf('\n', caret) < 0 ? undefined : value.indexOf('\n', caret))
    const punctuate = current!.property && !rest.trim()
    close()
    replace(area, start, caret, punctuate ? `${word}: ;` : word, start + word.length + (punctuate ? 2 : 0))
    close() // The insertion itself must not open the list again.
    document.ariaNotify(`${word} inserted`)
  }

  const update = () => {
    const { selectionStart: caret, selectionEnd, value } = area
    current = caret === selectionEnd ? suggest(value, caret, language) : null
    if (!current || (!asked && caret - current.start < MIN_PREFIX && !(language === 'js' && value[current.start - 1] === '.' && caret > current.start))) return close()
    // Collect once per word; the later letters only narrow it down.
    if (current.start !== wordStart) words = current.words.map((w) => [...w])
    wordStart = current.start
    const prefix = value.slice(current.start, caret)
    const lower = prefix.toLowerCase()
    const found = new Set<string>()
    for (const source of words) for (const word of source) {
      // The first letter's case counts: `li` does not mean `LinearAccelerationSensor`.
      if (word !== prefix && (!prefix || word[0] === prefix[0]) && word.toLowerCase().startsWith(lower)) found.add(word)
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
    list.style.maxHeight = ''
    // Zoomed in, neither side may have room for all of it. Then it scrolls, on the larger side.
    const below = innerHeight - rect.bottom
    const above = list.offsetHeight > below && rect.top > below
    const height = Math.min(list.offsetHeight, above ? rect.top : below)
    list.style.maxHeight = `${height}px`
    list.style.left = `${Math.max(0, Math.min(rect.left, innerWidth - list.offsetWidth))}px`
    list.style.top = `${above ? rect.top - height : rect.bottom}px`
    activate(0)
  }

  area.addEventListener('input', (e) => {
    // Only while typing words, not after a paste, undo or an edit of ours.
    const { inputType, data } = e as InputEvent
    if (!asked && !opensByItself()) return
    if (inputType === 'deleteContentBackward' ? options.length : inputType === 'insertText' && /[\w$.-]/.test(data ?? '')) update()
    else close()
  })
  area.addEventListener('blur', close)
  // The caret goes elsewhere, and the suggestions are for where it was.
  area.addEventListener('pointerdown', close)
  // Capture: these keys are ours before the editor's own handlers see them.
  area.addEventListener('keydown', (e) => {
    if (e.isComposing || e.key === 'Shift') return
    const wasEscaped = escaped
    escaped = e.key === 'Escape'
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey
    if (e.key === ' ' && e.ctrlKey && !e.metaKey && !e.altKey) {
      close()
      asked = true
      update()
      if (!options.length) {
        asked = false
        document.ariaNotify('No suggestions here')
      }
    } else if (e.key === 'Enter' && plain && asked && options.length) accept(active)
    // Where Tab moves the focus, it does nothing else.
    else if (e.key === 'Tab' && plain && !wasEscaped && !(e.isTrusted && area.closest('[data-tab-moves]')) && area.selectionStart === area.selectionEnd) {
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
  document.addEventListener('scroll', (e) => e.target !== list && close(), { capture: true, passive: true })
  // Pressing must not take the focus, and with it the list, away.
  list.addEventListener('mousedown', (e) => e.preventDefault())
  // Click: voice control and screen readers send nothing else.
  list.addEventListener('click', (e) => {
    const index = [...list.children].indexOf(e.target as Element)
    if (index >= 0) accept(index)
  })
}
