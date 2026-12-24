// The dots: pictures of the recent ones, and one search through them, their code and all commands, or
// only commands after a ">". In a modal dialog, so the browser keeps the page behind it as it is, takes
// Escape and Back, and returns the focus. The search is a combobox: the focus stays in the field.
// Also what is offered after copying the link, because those are commands too.
import type { App } from './commands'
import type { Theme } from './theme'
import type { Dot } from './dot'
import { element, icon, style } from './element'
import css from './palette.css?inline'

export { helpTyping } from './keyboard'

/** `lower` is what gets searched. */
type Code = { label: string; text: string; lower: string }
type Item = {
  title: string
  /** Finds it again when the list changes. The title, if missing. */
  key?: string
  /** Of a command. Dots have a picture. */
  icon?: string
  /** For dots: their code, once it is unpacked. */
  code?: Code[]
  /** The line of code that matched. */
  snippet?: string
  /** What else finds it, from the third letter on. */
  words?: string
  /** On the right: a time, or keys. */
  hint?: string
  /** For Ctrl/⌘ Enter: opens in a new tab. */
  url?: () => string | undefined
  run: () => unknown
}
type Group = { name: string; items: Item[] }

/** Like Raycast: opened again by key this soon, the search is as you left it. */
const KEEP_MS = 90_000
const SNIPPET = 120
const COUNT_DELAY = 800
const GITHUB = 'https://github.com/fgeierst/dotfivepen'

const ICONS = {
  back: 'M19 12H5M11 18l-6-6 6-6',
  plus: 'M12 5v14M5 12h14',
  copy: 'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2',
  open: 'M12 15V3M7 8l5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  out: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  save: 'M12 3v12M7 10l5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  send: 'M12 15V3M8 6l4-4 4 4M6 10H5v11h14V10h-1',
  size: 'M12 4v16M8 8l-4 4 4 4M16 8l4 4-4 4',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  keys: 'M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8',
  list: 'M4 6h16M4 12h10M4 18h7',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  go: 'M5 12h14M13 6l6 6-6 6',
}
const THEMES: Record<Theme, { title: string; option: string; icon: string }> = {
  system: { title: 'Theme like my device', option: 'Like my device', icon: 'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M8 21h8M12 17v4' },
  light: { title: 'Light theme', option: 'Light', icon: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4' },
  dark: { title: 'Dark theme', option: 'Dark', icon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.500 10.500' },
}

const codeOf = ({ FIELDS, LABELS }: App, dot: Dot): Code[] => FIELDS.map((f) => ({ label: LABELS[f], text: dot[f], lower: dot[f].toLowerCase() }))

/** The code of the recent dots, by id. Unpacked when it is first needed, and again when a dot has changed. */
const unpacked = new Map<string, { url: string; code: Code[] }>()

const isStale = ({ dotUrl }: App, id: string) => unpacked.get(id)?.url !== dotUrl(id)

async function unpack(app: App, id: string): Promise<Code[]> {
  const url = app.dotUrl(id)
  const known = unpacked.get(id)
  if (!url || known?.url === url) return known?.code ?? []
  const dot = await app.decodeDot(url.slice(url.indexOf('=') + 1)).catch(() => null) // Damaged: only its title is found.
  const code = dot ? codeOf(app, dot) : []
  unpacked.set(id, { url, code })
  return code
}

/**
 * What a dot looks like: its code, rendered small, so that no pictures need to be kept. The sandbox
 * allows nothing, so scripts do not run. A dot that a script makes has no HTML; that shows its code.
 */
function draw([html, css, js]: Code[]) {
  const style = css.text.replace(/<\/(style)/gi, '<\\/$1')
  const code = (js.text || css.text).slice(0, 1000).replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))
  const el = element('iframe', { tabIndex: -1, inert: true })
  el.setAttribute('sandbox', '')
  el.srcdoc = `<!doctype html><html lang="en"><meta charset="utf-8"><style>${style}</style><body>${html.text.trim() ? html.text : `<pre style="font: 1.5rem/1.5 monospace">${code}</pre>`}`
  return el
}

const dotsOf = ({ recentDots, currentDot, timeAgo, dotUrl, session }: App): Item[] =>
  recentDots().map(({ id, title, time }) => ({
    key: id,
    title: title || 'Untitled',
    code: unpacked.get(id)?.code,
    hint: id === currentDot() ? 'Open now' : timeAgo(time),
    url: () => dotUrl(id),
    run: () => session.open(id),
  }))

/** The editor that last had the focus: commands are often called from elsewhere. */
let lastArea: HTMLTextAreaElement | undefined
const track = (el: EventTarget | null) => {
  if ((el as Element).matches?.('.code textarea')) lastArea = el as HTMLTextAreaElement
}
track(document.activeElement)
addEventListener('focusin', (e) => track(e.target))
const editing = ({ FIELDS, LABELS }: App) => {
  const area = lastArea ?? document.querySelector<HTMLTextAreaElement>('.code textarea')!
  const field = FIELDS.find((f) => area.closest(`#${f}`))!
  return { area, field, label: LABELS[field], lines: area.value.split('\n') }
}

function whereAmI(app: App) {
  const { area, label, lines } = editing(app)
  const before = area.value.slice(0, area.selectionStart).split('\n')
  return `${label}, line ${before.length} of ${lines.length}, column ${before.at(-1)!.length + 1}`
}

/** `:12`, as in VS Code, or in words, as it is said. Without a number: undefined, or 0 after the colon alone. */
function lineIn(query: string) {
  const [, short, long] = /^\s*>?\s*(?::\s*(\d*)|go to line\s+(\d+))\s*$/i.exec(query) ?? []
  return short === undefined && long === undefined ? undefined : Number(short ?? long)
}

function goToLine(app: App, wanted: number): Item {
  const { area, field, label, lines } = editing(app)
  const line = Math.min(wanted, lines.length)
  return { title: `Go to line ${line} in ${label}`, icon: ICONS.go, run: () => {
    const start = lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0)
    area.setSelectionRange(start, start)
    // The browser brings the caret into view when the focus arrives.
    area.blur()
    app.layout.go(field, true)
    app.tell(`Line ${line}: ${lines[line - 1].trim() || 'empty'}`)
  } }
}

const suggestsByItself = () => {
  try {
    return localStorage.getItem('suggestions') !== 'asked'
  } catch {
    return true
  }
}
function toggleSuggestions({ tell }: App) {
  const asked = suggestsByItself()
  try {
    localStorage.setItem('suggestions', asked ? 'asked' : 'typing')
    tell(asked ? 'Suggestions open with Control Space' : 'Suggestions open while typing')
  } catch {
    tell('Not changed: this browser does not let the page store anything')
  }
}

const commandsOf = (app: App): Item[] => {
  const { FIELDS, LABELS, MAC, history, session, layout, tell, move, duplicate, pickFile, previewLink, switchTheme } = app
  const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
  const done = (message: string | void) => message && tell(message)
  /** Moves the divider by keys: it knows its limits, and saves. Without dragging: for voice control, and for hands that cannot. */
  const enlarge = (name: string, wide: string, tall: string) => {
    const divider = find('[role=separator]')
    if (!divider.checkVisibility()) return []
    const key = divider.ariaOrientation === 'vertical' ? wide : tall
    return [{ title: `Enlarge ${name}`, icon: ICONS.size, words: 'resize bigger wider taller grow', run: () => {
      for (let i = 0; i < 2; i++) divider.dispatchEvent(new KeyboardEvent('keydown', { key }))
      tell(`${name} enlarged`)
    } }]
  }
  const theme = (to: Theme) => ({ title: THEMES[to].title, icon: THEMES[to].icon, words: 'theme: switch appearance color mode', run: () => (switchTheme(to), tell(`Theme: ${to}`)) })
  // Asked before the dots close: right after that, Chromium says that the caret is at the start, until the next focus or frame.
  const here = whereAmI(app)
  return [
    { title: 'New dot', icon: ICONS.plus, words: 'create', url: () => './', run: () => leave(app) },
    { title: 'Duplicate', icon: ICONS.copy, words: 'copy fork', run: duplicate },
    { title: 'Open HTML file…', icon: ICONS.open, words: 'load import upload', run: () => pickFile(session.load) },
    { title: 'Copy link', icon: ICONS.link, words: 'share url', run: () => find('.copy').click() },
    { title: 'Open result in a new tab', icon: ICONS.out, words: 'preview', url: previewLink, run: () => open(previewLink(), '_blank', 'noopener') },
    { title: 'Save as HTML', icon: ICONS.save, words: 'download export file', run: async () => done(await app.saveHtml(session)) },
    { title: 'Copy as Markdown', icon: ICONS.copy, words: 'export share', run: () => markdown(app) },
    ...(history.can('undo') ? [{ title: 'Undo', icon: ICONS.undo, hint: MAC ? '⌘ Z' : 'Ctrl Z', run: () => move('undo') }] : []),
    ...(history.can('redo') ? [{ title: 'Redo', icon: ICONS.redo, hint: MAC ? '⇧ ⌘ Z' : 'Shift Ctrl Z', run: () => move('redo') }] : []),
    { title: 'Rename this dot', icon: ICONS.pencil, words: 'title', run: () => find<HTMLInputElement>('.title').select() },
    ...FIELDS.map((f) => ({ title: `Go to ${LABELS[f]}`, icon: ICONS.go, words: 'focus', run: () => layout.go(f, true) })),
    { title: 'Go to line…', icon: ICONS.go, words: 'number jump', hint: ':12', run: () => toggle!(app, ':', true) },
    { title: 'Go to Result', icon: ICONS.go, words: 'focus', run: () => layout.go('result', true) },
    ...enlarge('code', 'ArrowRight', 'ArrowUp'),
    ...enlarge('result', 'ArrowLeft', 'ArrowDown'),
    { title: 'Where am I?', icon: ICONS.go, words: 'cursor position line column', hint: here, run: () => tell(here) },
    { title: 'Show suggestions', icon: ICONS.list, words: 'complete autocomplete', hint: 'Ctrl Space', run: async () => {
      const { area, field } = editing(app)
      if (document.activeElement === area) {
        area.blur() // See `here`.
        area.focus()
      } else {
        layout.go(field, true)
        await document.activeViewTransition?.finished
        // Scrolling there would close them.
        await new Promise((done) => requestAnimationFrame(() => setTimeout(done)))
      }
      area.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', ctrlKey: true, cancelable: true }))
    } },
    { title: suggestsByItself() ? 'Suggestions only when asked for' : 'Suggestions while typing', icon: ICONS.list, words: 'complete autocomplete accessibility screen reader', run: () => toggleSuggestions(app) },
    { title: app.tabMoves() ? 'Tab key indents' : 'Tab key moves the focus', icon: ICONS.keys, words: 'keyboard trap accessibility leave', hint: 'Ctrl M', run: app.toggleTab },
    { title: 'Help with keys and screen readers', icon: ICONS.keys, words: 'accessibility shortcuts keyboard voice', run: () => showHelp(app) },
    theme('system'),
    theme('light'),
    theme('dark'),
    { title: 'dotfivepen on GitHub', icon: ICONS.out, words: 'source about', run: () => open(GITHUB, '_blank', 'noopener') },
  ]
}

/** To a new dot. A link, because the session saves the last edits before one is followed. */
function leave({ session }: App) {
  const a = element('a', { href: './' })
  a.addEventListener('click', session.leave)
  a.click()
}

/** 0 is best: the title starts with it, then a word does, then it is anywhere, then only in `words`, then only in the code. */
function score({ title, words = '', code = [] }: Item, terms: string[]): number {
  const text = title.toLowerCase()
  let worst = 0
  for (const term of terms) {
    const at = text.indexOf(term)
    if (at < 0 && (term.length < 3 || !words.includes(term))) {
      // One letter is in all code.
      if (term.length < 2 || !code.some((c) => c.lower.includes(term))) return Infinity
      worst = 4
      continue
    }
    const startsWord = at === 0 || text.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(term))
    worst = Math.max(worst, at < 0 ? 3 : startsWord ? (text.startsWith(terms[0]) ? 0 : 1) : 2)
  }
  return worst
}

/** The line with the first term that the title does not have, cut to what is around it. */
function snippetOf({ title, code = [] }: Item, terms: string[]) {
  const term = terms.find((t) => !title.toLowerCase().includes(t))
  const found = term && code.find((c) => c.lower.includes(term))
  if (!found) return
  const at = found.lower.indexOf(term)
  const start = Math.max(found.text.lastIndexOf('\n', at) + 1, at - SNIPPET / 4)
  return `${found.label}: ${found.text.slice(start, start + SNIPPET).split('\n')[0].trim()}`
}

/** The matching groups, best first. Equal ones stay in order, so newer dots come before older. */
function find(app: App, value: string): { groups: Group[]; terms: string[] } {
  const onlyCommands = value.trimStart().startsWith('>')
  const terms = value.replace(/^\s*>/, '').toLowerCase().split(/\s+/).filter(Boolean)
  const commands = { name: 'Commands', items: commandsOf(app) }
  if (!terms.length) return { terms, groups: onlyCommands ? [commands] : [] }
  const line = lineIn(value)
  const groups = [...(onlyCommands ? [] : [{ name: 'Dots', items: dotsOf(app) }]), commands]
    .map(({ name, items }) => {
      const scored = items.map((item) => ({ item, score: score(item, terms) })).filter((s) => s.score < Infinity).sort((a, b) => a.score - b.score)
      return { name, items: scored.map((s) => (s.score === 4 ? { ...s.item, snippet: snippetOf(s.item, terms) } : s.item)), best: scored[0]?.score }
    })
    .filter((g) => g.items.length)
    .sort((a, b) => a.best - b.best)
  if (line) groups.unshift({ name: 'Line', items: [goToLine(app, line)], best: 0 })
  return { terms, groups }
}

/** The title, with what was typed in bold. As text: titles come from links, which anyone can write. */
function highlight(title: string, terms: string[], className = 'hit') {
  const span = element('span', { className })
  if (!terms.length) return span.append(title), span
  const pattern = new RegExp(`(${terms.map((t) => RegExp.escape(t)).join('|')})`, 'i')
  title.split(pattern).forEach((part, i) => part && span.append(i % 2 ? element('b', {}, part) : part))
  return span
}

/** Puts these children there, without taking out any that stay: their pictures would load again. */
function arrange(parent: HTMLElement, children: HTMLElement[]) {
  for (const old of [...parent.children]) if (!children.includes(old as HTMLElement)) old.remove()
  children.forEach((child, i) => {
    const at = parent.children[i] ?? null
    if (at === child) return
    if (child.isConnected && child.parentElement && 'moveBefore' in parent) (parent as unknown as { moveBefore: typeof parent.insertBefore }).moveBefore(child, at)
    else parent.insertBefore(child, at)
  })
}

function createDots() {
  style(css)

  let app!: App
  let items: Item[] = []
  let options: HTMLElement[] = []
  let active = 0
  let left = { query: '', key: '', time: 0 }
  try {
    left = JSON.parse(sessionStorage.palette)
  } catch {} // Nothing kept yet, or storage is blocked.
  const known = new Map<string, HTMLElement>()

  const dialog = element('dialog', { id: 'dots', ariaLabel: 'Dots', tabIndex: -1 })
  dialog.setAttribute('closedby', 'any')
  const input = element('input', { type: 'text', placeholder: 'Search dots', autocomplete: 'off', spellcheck: false, role: 'combobox', ariaLabel: 'Search dots, code and commands', ariaAutoComplete: 'list', ariaExpanded: 'false' })
  input.setAttribute('aria-controls', 'palette-list')
  input.setAttribute('aria-describedby', 'palette-hint')
  const list = element('div', { id: 'palette-list', role: 'listbox', ariaLabel: 'Results', tabIndex: -1 }) // Else Tab stops there, because it scrolls.
  const empty = element('p', { className: 'empty', role: 'status' })
  const hint = element('p', { id: 'palette-hint', hidden: true })
  const tiles = element('ul')
  const note = element('p')
  const browse = element('div', { className: 'browse' }, tiles, note, createEnd(() => app, () => close()))
  const exit = element('button', { type: 'button', className: 'back' }, icon(ICONS.back))
  const close = () => dialog.close()
  exit.addEventListener('click', close)
  // The search is first, so that Tab goes from there to what it is for. On touch screens it is shown at the bottom.
  // The bar, which has the other heading, is hidden.
  dialog.append(element('h1', {}, 'Dots'), element('search', {}, exit, input), list, empty, hint, browse)
  document.querySelector('main')!.before(dialog)

  // Pictures are drawn when they come into view, one after the other.
  const code = new WeakMap<Element, () => Code[] | Promise<Code[]>>()
  let drawing = Promise.resolve()
  const seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      seen.unobserve(target)
      drawing = drawing.then(async () => {
        const found = await code.get(target)!()
        if (found.length && target.isConnected) target.append(draw(found))
      })
    }
  }, { scrollMargin: '100px' } as IntersectionObserverInit)
  const picture = (of: () => Code[] | Promise<Code[]>) => {
    const el = element('span', { className: 'picture', ariaHidden: 'true' })
    code.set(el, of)
    seen.observe(el)
    return el
  }

  const activate = (index: number) => {
    options[active]?.setAttribute('aria-selected', 'false')
    active = index
    const option = options[active]
    option?.setAttribute('aria-selected', 'true')
    // The first one brings its heading along.
    if (active) option?.scrollIntoView({ block: 'nearest' })
    else list.scrollTop = 0
    // Not again for the same one: it would be read out again.
    if (option && input.getAttribute('aria-activedescendant') === option.id) return
    if (option) input.setAttribute('aria-activedescendant', option.id)
    else input.removeAttribute('aria-activedescendant')
  }

  const keyOf = (item?: Item) => item?.key ?? item?.title ?? ''

  /** Also in the session, because opening a dot reloads the page. */
  const remember = () => {
    left = { query: input.value, key: keyOf(items[active]), time: Date.now() }
    try {
      sessionStorage.palette = JSON.stringify(left)
    } catch {} // Blocked or full: then only until the page is left.
  }

  const choose = (index: number, newTab: boolean) => {
    const item = items[index]
    if (!item) return
    const url = newTab && item.url?.()
    // Not only when it has closed: a dot that opens replaces the page.
    remember()
    // Closing first gives the focus back, so that a command can move it.
    close()
    if (url) open(url, '_blank', 'noopener')
    else void item.run()
  }

  let counting = 0
  /** The list gets shorter while typing. Says so once, in a pause. If it is empty, `empty` does. */
  const count = () => {
    clearTimeout(counting)
    counting = window.setTimeout(() => {
      if (dialog.open && items.length) document.ariaNotify(`${items.length} ${items.length === 1 ? 'result' : 'results'}`)
    }, COUNT_DELAY)
  }

  let unpacking = false
  /** Then shows what the code adds, without moving the selection. */
  const searchCode = async () => {
    unpacking = true
    const dots = app.recentDots()
    for (const id of unpacked.keys()) if (!dots.some((d) => d.id === id)) unpacked.delete(id)
    for (const { id } of dots) await unpack(app, id)
    unpacking = false
    if (!dialog.open) return
    search(keyOf(items[active]))
    count()
  }

  const optionOf = (item: Item) => {
    const key = keyOf(item)
    let option = known.get(key)
    if (!option) {
      const { key: id, icon: path, hint } = item
      const here = !!id && id === app.currentDot()
      option = element('div', { id: `palette-${encodeURIComponent(key)}`, role: 'option' }, path ? icon(path) : picture(() => unpack(app, id!)), element('span', { className: 'text' }))
      if (here) option.ariaCurrent = 'page'
      if (hint) option.append(element('span', { className: 'hint' }, hint))
      known.set(key, option)
    }
    return option
  }

  /** Selects the item with this key, or else the first. */
  const search = (key = '') => {
    if (!unpacking && /^\s*[^\s>]/.test(input.value) && app.recentDots().some(({ id }) => isStale(app, id))) void searchCode()
    const { groups, terms } = find(app, input.value)
    items = groups.flatMap((g) => g.items)
    options = items.map(optionOf)
    arrange(list, groups.map(({ name, items }) => {
      const id = `palette-group-${name}`
      const group = document.getElementById(id) ?? element('div', { id, role: 'group', ariaLabel: name })
      group.firstChild ?? group.append(element('div', { className: 'heading', role: 'presentation' }, name))
      arrange(group, [group.firstChild as HTMLElement, ...items.map(optionOf)])
      return group
    }))
    items.forEach((item, index) => {
      options[index].ariaSelected = 'false'
      options[index].querySelector('.text')!.replaceChildren(highlight(item.title, terms), ...(item.snippet ? [highlight(item.snippet, terms, 'snippet')] : []))
    })
    const searching = !!input.value.trim()
    browse.hidden = searching
    list.hidden = !items.length
    input.ariaExpanded = String(!!items.length)
    const none = items.length || !searching ? '' : lineIn(input.value) === 0 ? `Type a line number, up to ${editing(app).lines.length}` : unpacking ? 'Searching…' : `No dot or command matches “${input.value.trim()}”`
    if (empty.textContent !== none) empty.textContent = none
    active = 0
    activate(Math.max(0, items.findIndex((item) => keyOf(item) === key)))
  }

  /** New dot, this dot, and the others. */
  const showTiles = () => {
    const { session, currentDot, recentDots, dotUrl, timeAgo, duplicate, FIELDS } = app
    const tile = (pic: HTMLElement, title: string, run: () => unknown, url: () => string | undefined, ...rest: HTMLElement[]) => {
      const button = element('button', { type: 'button', className: 'tile' }, pic, element('span', {}, title), ...rest)
      button.addEventListener('click', (e) => {
        const to = (e.ctrlKey || e.metaKey) && url()
        if (to) return open(to, '_blank', 'noopener')
        close()
        void run()
      })
      return button
    }
    const plus = element('span', { className: 'picture plus', ariaHidden: 'true' }, icon(ICONS.plus))
    const rows = [element('li', {}, tile(plus, 'New dot', () => leave(app), () => './'))]
    const dots = recentDots()
    const here = dots.find(({ id }) => id === currentDot())
    if (here || FIELDS.some((f) => session.dot[f].trim())) {
      const current = tile(picture(() => codeOf(app, session.dot)), session.dot.title || 'Untitled', () => {}, () => undefined)
      current.ariaCurrent = 'page'
      const copy = element('button', { type: 'button', className: 'duplicate', title: 'Continue in a copy' }, 'Duplicate')
      copy.addEventListener('click', () => {
        close()
        duplicate()
      })
      rows.push(element('li', {}, current, copy))
    }
    for (const { id, title, time } of dots) {
      if (id === currentDot()) continue
      const when = element('time', { dateTime: new Date(time).toISOString() }, timeAgo(time))
      rows.push(element('li', {}, tile(picture(() => unpack(app, id)), title || 'Untitled', () => session.open(id), () => dotUrl(id), when)))
    }
    tiles.replaceChildren(...rows)
    note.textContent = dots.length ? 'Kept only in this browser.' : 'Dots you edit show up here. They are kept only in this browser.'
    browse.querySelector('select')!.value = app.currentTheme()
    hint.textContent = `${app.MAC ? 'Command' : 'Control'} Enter opens a dot in a new tab`
    exit.ariaLabel = `Back to ${session.dot.title || 'Untitled'}`
  }

  input.addEventListener('input', () => {
    search()
    count()
  })
  dialog.addEventListener('close', () => {
    if (dialog.open) return // Again, in the meantime.
    remember()
    // Pictures take memory, and dots change.
    known.clear()
    list.replaceChildren()
    tiles.replaceChildren()
  })
  // A click in the list keeps the focus in the field.
  list.addEventListener('mousedown', (e) => e.preventDefault())
  list.addEventListener('click', (e) => choose(options.indexOf((e.target as Element).closest<HTMLElement>('[role=option]')!), e.ctrlKey || e.metaKey))
  // Where the browser does not know closedby. The page behind gets no clicks either way.
  if (!('closedBy' in HTMLDialogElement.prototype)) dialog.addEventListener('click', ({ target, clientX }) => {
    if (target === dialog && clientX > dialog.offsetWidth) close()
  })
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step && options.length) activate((active + step + options.length) % options.length)
    else if (e.key === 'Enter') choose(active, e.ctrlKey || e.metaKey)
    else return
    e.preventDefault()
  })

  return (current: App, query: string, byKey: boolean) => {
    if (dialog.open) return close()
    app = current
    const kept = byKey && !query && Date.now() - left.time < KEEP_MS
    input.value = kept ? left.query : query
    showTiles()
    // Gives the focus back to its button, which can take it back from here.
    popover?.hidePopover()
    dialog.showModal()
    search(kept ? left.key : '')
    // On a touch screen the search would open the keyboard, over the pictures.
    ;(byKey || matchMedia('(pointer: fine)').matches ? input : dialog).focus()
    // So that typing starts a new search.
    if (kept) input.select()
  }
}

/** Below the pictures, for what is seldom needed. The theme is only here and in the search. */
function createEnd(app: () => App, close: () => void) {
  const file = element('button', { type: 'button', title: 'Or drop a file on the page' }, 'Open a file')
  file.addEventListener('click', () => {
    // The bar says it if the file cannot be used.
    close()
    app().pickFile(app().session.load)
  })
  return element('div', { className: 'end' }, file, createThemeSelect(app), element('a', { href: GITHUB }, 'GitHub'))
}

function createThemeSelect(app: () => App) {
  const select = element('select', {}, ...Object.entries(THEMES).map(([value, { option }]) => element('option', { value }, option)))
  select.addEventListener('change', () => app().switchTheme(select.value as Theme))
  return element('label', {}, 'Theme', select)
}

let toggle: ReturnType<typeof createDots> | undefined
/** Opens the dots, or closes them if they are open. */
export const toggleDots = (app: App, query: string, byKey: boolean) => (toggle ??= createDots())(app, query, byKey)

let popover: HTMLElement | undefined

/** After copying: says so, and offers other ways to share. */
export function offerMore(app: App, done: string) {
  const { session, tell, previewLink, saveHtml } = app
  // One of them was to copy something else. The focus stays where it is.
  if (popover?.matches(':popover-open')) {
    popover.ariaLabel = popover.querySelector('h2')!.textContent = done
    popover.querySelector('p')?.remove()
    return
  }
  popover?.remove()
  const heading = element('h2', {}, done)
  const row = (path: string, title: string, run: () => unknown) => {
    const button = element('button', { type: 'button' }, icon(path), title)
    button.addEventListener('click', run)
    return button
  }
  const close = () => popover!.hidePopover()
  // noopener: its own process, so a slow dot there does not slow down typing here.
  const result = element('a', { href: previewLink(), target: '_blank', rel: 'noopener', title: 'Follows your edits while this editor is open' }, icon(ICONS.out), 'Open result in a new tab')
  result.addEventListener('click', close)
  popover = element('section', { className: 'more', popover: 'auto', ariaLabel: done }, heading,
    ...(done.startsWith('Link') ? [element('p', {}, 'Whoever opens it sees the result first. What they change is their own copy.')] : []),
    ...('share' in navigator ? [row(ICONS.send, 'Send with another app', async () => {
      close()
      await navigator.share({ title: session.dot.title, url: location.href }).catch(() => {}) // Canceled.
    })] : []),
    result,
    row(ICONS.save, 'Save as HTML', async () => {
      close()
      const saved = await saveHtml(session)
      if (saved) tell(saved)
    }),
    row(ICONS.copy, 'Copy as Markdown', () => markdown(app)),
  )
  const button = document.querySelector<HTMLElement>('.copy')!
  // Tab moves on past its end. Then it would only be in the way.
  popover.addEventListener('focusout', ({ relatedTarget }) => relatedTarget && relatedTarget !== button && !popover!.contains(relatedTarget as Node) && close())
  // Not `toggle`: that comes after the focus is back on the button, which would be read out with the old name.
  popover.addEventListener('beforetoggle', (e) => (button.lastChild!.textContent = (e as ToggleEvent).newState === 'open' ? 'Copied' : 'Copy link'))
  button.after(popover)
  popover.showPopover()
}

let help: HTMLDialogElement | undefined

/** What can be done with keys, on one page, for whoever cannot look around for it. */
function showHelp({ MAC }: App) {
  const mod = MAC ? '⌘' : 'Ctrl'
  const rows = {
    'Leave an editor': 'Esc, then Tab',
    'Let Tab always leave, or indent again': 'Ctrl M',
    'Take a suggestion, expand Emmet, or indent': 'Tab',
    'Ask for suggestions; Enter takes one': 'Ctrl Space',
    'Comment or uncomment lines': `${mod} /`,
    'Undo and redo': `${mod} Z, ${MAC ? '⇧ ⌘' : 'Shift Ctrl'} Z`,
    'Search dots and commands': `${mod} K`,
    'Go to line 12': `${mod} K, then :12`,
    'Hear or see where the cursor is': `${mod} K, then “where am I”`,
    'Resize code and result': 'Arrow keys, on the divider',
  }
  if (!help) {
    help = element('dialog', { className: 'help', ariaLabel: 'Help with keys and screen readers' })
    help.setAttribute('closedby', 'any')
    const done = element('button', { type: 'button' }, 'Close')
    done.addEventListener('click', () => help!.close())
    help.append(
      // First, so that the focus is at the top, and the rest follows.
      element('header', {}, element('h1', {}, 'Keys and screen readers'), done),
      element('p', {}, 'Each editor is one text field with all of its code. In a screen reader, use the mode for typing in forms.'),
      element('dl', {}, ...Object.entries(rows).map(([what, keys]) => element('div', {}, element('dt', {}, what), element('dd', {}, keys)))),
      element('p', {}, `By voice: open the dots, then say the name of a command, such as “Enlarge code”.`),
    )
    document.querySelector('main')!.before(help)
  }
  help.showModal()
}

async function markdown(app: App) {
  const done = await app.copyMarkdown(app.session)
  if (!done) return
  app.tell(done)
  offerMore(app, done)
}
