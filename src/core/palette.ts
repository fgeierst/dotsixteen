// The command palette, modeled on GitHub's: it searches the recent dots and all commands,
// and only commands after a ">". A combobox in a dialog: the focus stays in the field.
import type { App } from './commands'
import type { Theme } from './theme'
import type { Field } from './dot'
import css from './palette.css?inline'

/** `lower` is what gets searched. */
type Code = { label: string; text: string; lower: string }
type Item = {
  title: string
  icon: string
  /** Finds it again when the list changes. The title, if missing. */
  key?: string
  /** For dots: their code, once it is unpacked. */
  code?: Code[]
  /** The line of code that matched. */
  snippet?: string
  /** What else finds it, from the third letter on. */
  words?: string
  /** On the right: a time, or keys. */
  hint?: string
  keys?: string[]
  /** For Ctrl/⌘ Enter: opens in a new tab. */
  url?: () => string | undefined
  run: () => unknown
}
type Group = { name: string; items: Item[] }

/** How many dots to list before anything is typed. */
const RECENT = 5
/** Like Raycast: opened again this soon, it is as you left it. */
const KEEP_MS = 90_000
const SNIPPET = 120
const COUNT_DELAY = 800

const ICONS = {
  search: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M10.5 10.5 14 14',
  dot: 'M9.5 1.5h-6v13h9v-10zM9.5 1.5v3h3',
  plus: 'M8 3v10M3 8h10',
  fork: 'M4 5v1.5L8 9l4-2.5V5M8 9v2M4 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M12 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M8 11a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3',
  link: 'M6.5 9.5l3-3M7 4.5 9 2.7a3 3 0 0 1 4.3 4.3L11.5 9M9 11.5 7 13.3A3 3 0 0 1 2.7 9L4.5 7',
  pencil: 'M2.5 13.5l.7-3.2 7.8-7.8 2.5 2.5-7.8 7.8zM9.5 4l2.5 2.5',
  undo: 'M6 2.5 2.5 6 6 9.5M3 6h6.5a4 4 0 0 1 0 8H7',
  redo: 'M10 2.5 13.5 6 10 9.5M13 6H6.5a4 4 0 0 0 0 8H9',
  history: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2M8 4.5V8l2.5 1.5',
  pane: 'M2 3h12v10H2zM2 6h12',
  go: 'M3 8h10M9 4l4 4-4 4',
  load: 'M8 10.5v-8M5 5.5l3-3 3 3M3 10v3.5h10V10',
  save: 'M8 2.5v8M5 7.5l3 3 3-3M3 10v3.5h10V10',
  copy: 'M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3',
  out: 'M6.5 3H3v10h10V9.5M9.5 2.5h4v4M13.5 2.5 7.5 8.5',
}

/** Half and half, a sun, a moon. */
const THEME_ICONS: Record<Theme, string> = {
  system: 'M8 2a6 6 0 0 0 0 12 6 6 0 0 0 0-12v12a6 6 0 0 0 0-12',
  light: 'M8 5a3 3 0 0 0 0 6 3 3 0 0 0 0-6M8 1v1M8 14v1M1 8h1M14 8h1M3 3l.7.7M12.3 12.3l.7.7M13 3l-.7.7M3.7 12.3 3 13',
  dark: 'M13.5 9.5A6 6 0 1 1 6.5 2.5a5 5 0 0 0 7 7z',
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: (Node | string)[]) => {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children)
  return el
}

const SVG = 'http://www.w3.org/2000/svg'
const icon = (d: string, solid = false) => {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('aria-hidden', 'true')
  if (solid) svg.classList.add('solid')
  svg.appendChild(document.createElementNS(SVG, 'path')).setAttribute('d', d)
  return svg
}

/** The code of the recent dots, by id. Unpacked when it is first searched, and again when a dot has changed. */
const unpacked = new Map<string, { url: string; code: Code[] }>()

const isStale = ({ dotUrl }: App, id: string) => unpacked.get(id)?.url !== dotUrl(id)

async function unpack({ recentDots, dotUrl, decodeDot, LABELS }: App) {
  const dots = recentDots()
  for (const id of unpacked.keys()) if (!dots.some((d) => d.id === id)) unpacked.delete(id)
  for (const { id } of dots) {
    const url = dotUrl(id)
    if (!url || unpacked.get(id)?.url === url) continue
    const dot = await decodeDot(url.slice(url.indexOf('=') + 1)).catch(() => null) // Damaged: only its title is found.
    const code = dot ? (Object.keys(LABELS) as Field[]).map((f) => ({ label: LABELS[f], text: dot[f], lower: dot[f].toLowerCase() })) : []
    unpacked.set(id, { url, code })
  }
}

const dotsOf = ({ recentDots, currentDot, timeAgo, dotUrl, session }: App, query: string): Item[] => {
  const all = recentDots()
  const listed = query ? all : all.filter(({ id }) => id !== currentDot()).slice(0, RECENT)
  return listed.map(({ id, title, time }) => ({
    key: id,
    title: title || 'Untitled',
    code: unpacked.get(id)?.code,
    icon: ICONS.dot,
    hint: id === currentDot() ? 'This dot' : timeAgo(time),
    url: () => dotUrl(id),
    run: () => session.open(id),
  }))
}

const commandsOf = ({ LABELS, MAC, session, tell, move, fork, pickFile, copyLink, saveHtml, copyMarkdown, skipTo, openDrawer, switchTheme }: App): Item[] => {
  /** Moves dividers by keys: they know their limits, and save. */
  const enlarge = (name: string, moves: [divider: string, key: string][]) => {
    const dividers = moves.map(([divider, key]) => ({ el: find(`[aria-label="Resize ${divider}"]`), key })).filter(({ el }) => el.checkVisibility())
    if (!dividers.length || !find(`#${name.toLowerCase()} .pane-head + *`).checkVisibility()) return []
    const run = () => {
      for (const { el, key } of [...dividers, ...dividers]) el.dispatchEvent(new KeyboardEvent('keydown', { key }))
      tell(`${name} enlarged`)
    }
    return [{ title: `Enlarge ${name}`, icon: ICONS.pane, words: 'resize bigger wider taller grow pane', run }]
  }
  const mod = MAC ? '⌘' : 'Ctrl'
  const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
  const can = (name: string) => find(`header [aria-label="${name}"]`).ariaDisabled !== 'true'
  const panes = Object.entries({ ...LABELS, result: 'Result' } satisfies Record<Field | 'result', string>)
  return [
    // The link itself, because it saves the last edits before it leaves.
    { title: 'New dot', icon: ICONS.plus, words: 'create', url: () => './', run: () => find('header a.button').click() },
    { title: 'Fork this dot', icon: ICONS.fork, words: 'copy duplicate', run: fork },
    { title: 'Load HTML file…', icon: ICONS.load, words: 'open import upload', run: () => pickFile(session.load) },
    { title: 'Copy link', icon: ICONS.link, words: 'share url', run: async () => tell(await copyLink(session)) },
    { title: 'Save as HTML', icon: ICONS.save, words: 'download export file', run: async () => tell(await saveHtml(session)) },
    { title: 'Copy as Markdown', icon: ICONS.copy, words: 'export share', run: async () => tell(await copyMarkdown(session)) },
    { title: 'Rename this dot', icon: ICONS.pencil, words: 'title', run: () => find<HTMLInputElement>('.title input').select() },
    ...(can('Undo') ? [{ title: 'Undo', icon: ICONS.undo, keys: [mod, 'Z'], run: () => move('undo') }] : []),
    ...(can('Redo') ? [{ title: 'Redo', icon: ICONS.redo, keys: ['Shift', mod, 'Z'], run: () => move('redo') }] : []),
    { title: 'Show recent dots', icon: ICONS.history, words: 'history drawer', run: openDrawer },
    ...panes.map(([id, name]) => ({ title: `Go to ${name}`, icon: ICONS.go, words: 'focus pane', run: () => skipTo(id) })),
    ...panes.map(([id, name]) => {
      const button = find(`#${id} .pane-head button`)
      return { key: `toggle ${id}`, title: `${button.ariaExpanded === 'true' ? 'Collapse' : 'Expand'} ${name}`, icon: ICONS.pane, words: 'toggle pane', run: () => {
        // If the focus is in there, it moves to the heading, which says the same.
        if (!find(`#${id}`).contains(document.activeElement)) tell(`${name} ${button.ariaExpanded === 'true' ? 'collapsed' : 'expanded'}`)
        button.click()
      } }
    }),
    // Without dragging: for voice control, and for hands that cannot.
    ...enlarge('HTML', [['HTML', 'ArrowDown']]),
    ...enlarge('CSS', [['HTML', 'ArrowUp'], ['CSS', 'ArrowDown']]),
    ...enlarge('JS', [[find('[aria-label="Resize CSS"]').checkVisibility() ? 'CSS' : 'HTML', 'ArrowUp']]),
    ...enlarge('Result', [['editors', 'ArrowLeft']]),
    ...(['system', 'light', 'dark'] as Theme[]).map((theme) => ({ title: `Theme: ${theme}`, icon: THEME_ICONS[theme], words: 'switch appearance color mode', run: () => switchTheme(theme) })),
    { title: 'See dotfivepen on GitHub', icon: ICONS.out, words: 'source about', run: () => open('https://github.com/fgeierst/dotfivepen', '_blank', 'noopener') },
  ]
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
function search(app: App, value: string): { groups: Group[]; terms: string[] } {
  const onlyCommands = value.trimStart().startsWith('>')
  const terms = value.replace(/^\s*>/, '').toLowerCase().split(/\s+/).filter(Boolean)
  const commands = { name: 'Commands', items: commandsOf(app) }
  if (!terms.length) return { terms, groups: [...(onlyCommands ? [] : [{ name: 'Recent dots', items: dotsOf(app, '') }]), commands].filter((g) => g.items.length) }
  const groups = [commands, ...(onlyCommands ? [] : [{ name: 'Dots', items: dotsOf(app, value) }])]
    .map(({ name, items }) => {
      const scored = items.map((item) => ({ item, score: score(item, terms) })).filter((s) => s.score < Infinity).sort((a, b) => a.score - b.score)
      return { name, items: scored.map((s) => (s.score === 4 ? { ...s.item, snippet: snippetOf(s.item, terms) } : s.item)), best: scored[0]?.score }
    })
    .filter((g) => g.items.length)
    .sort((a, b) => a.best - b.best)
  return { terms, groups }
}

/** The title, with what was typed in bold. As text: titles come from links, which anyone can write. */
function highlight(title: string, terms: string[], className = 'name') {
  const span = element('span', { className })
  if (!terms.length) return span.append(title), span
  const pattern = new RegExp(`(${terms.map((t) => RegExp.escape(t)).join('|')})`, 'i')
  title.split(pattern).forEach((part, i) => part && span.append(i % 2 ? element('b', {}, part) : part))
  return span
}

function createPalette() {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(css)
  document.adoptedStyleSheets.push(sheet)

  let app!: App
  let items: Item[] = []
  let options: HTMLElement[] = []
  let active = 0
  let left = { query: '', key: '', time: 0 }
  try {
    left = JSON.parse(sessionStorage.palette)
  } catch {} // Nothing kept yet, or storage is blocked.

  const input = element('input', { type: 'text', placeholder: 'Search dots or type > for commands', autocomplete: 'off', spellcheck: false, role: 'combobox', ariaLabel: 'Search dots and commands', ariaAutoComplete: 'list' })
  input.setAttribute('aria-controls', 'palette-list')
  input.setAttribute('aria-describedby', 'palette-hint')
  const list = element('div', { id: 'palette-list', role: 'listbox', ariaLabel: 'Results', tabIndex: -1 }) // Else Tab stops there, because it scrolls.
  const empty = element('p', { className: 'empty', role: 'status' })
  const close = element('button', { type: 'button' }, element('span', { className: 'visually-hidden' }, 'Close '), element('kbd', {}, 'Esc'))
  // The keys that the footer shows change with the selection, and are symbols.
  const spokenHint = element('p', { id: 'palette-hint', hidden: true })
  const keys = element('p', { className: 'keys' })
  const dialog = element('dialog', { className: 'palette', ariaLabel: 'Command palette' },
    element('div', { className: 'field' }, icon(ICONS.search), input, close),
    list,
    empty,
    spokenHint,
    element('footer', {}, element('p', {}, 'Type ', element('kbd', {}, '>'), ' for commands only'), keys),
  )
  document.body.append(dialog)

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
    const hint = (key: string[], does: string) => element('span', {}, ...key.map((k) => element('kbd', {}, k)), ` ${does}`)
    keys.replaceChildren(...(option ? [hint(['↵'], items[active].url ? 'open' : 'run')] : []), ...(items[active]?.url ? [hint([app.MAC ? '⌘' : 'Ctrl', '↵'], 'new tab')] : []))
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
    // Now, because the close event may come after the page has gone.
    remember()
    // Closing first gives the focus back, so that a command can move it.
    dialog.close()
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
    await unpack(app)
    unpacking = false
    if (!dialog.open) return
    render(keyOf(items[active]))
    count()
  }

  /** Selects the item with this key, or else the first. */
  const render = (key = '') => {
    if (!unpacking && /^\s*[^\s>]/.test(input.value) && app.recentDots().some(({ id }) => isStale(app, id))) void searchCode()
    const { groups, terms } = search(app, input.value)
    items = groups.flatMap((g) => g.items)
    options = []
    list.replaceChildren(...groups.map(({ name, items }, g) => {
      const heading = element('div', { id: `palette-group-${g}`, className: 'heading', role: 'presentation' }, name)
      const group = element('div', { role: 'group' }, heading)
      group.setAttribute('aria-labelledby', heading.id)
      for (const item of items) {
        const index = options.length
        const option = element('div', { id: `palette-${encodeURIComponent(keyOf(item))}`, role: 'option', ariaSelected: 'false' }, icon(item.icon, item.title.startsWith('Theme:')), element('span', { className: 'text' }, highlight(item.title, terms), ...(item.snippet ? [highlight(item.snippet, terms, 'snippet')] : [])))
        if (item.hint) option.append(element('span', { className: 'hint' }, item.hint))
        if (item.keys) option.append(element('span', { className: 'hint' }, ...item.keys.map((k) => element('kbd', {}, k))))
        option.addEventListener('click', (e) => choose(index, e.ctrlKey || e.metaKey))
        options.push(option)
        group.append(option)
      }
      return group
    }))
    list.hidden = !items.length
    input.ariaExpanded = String(!!items.length)
    const none = items.length ? '' : unpacking ? 'Searching…' : 'Nothing matches in commands or recent dots.'
    if (empty.textContent !== none) empty.textContent = none
    active = 0
    activate(Math.max(0, items.findIndex((item) => keyOf(item) === key)))
  }

  input.addEventListener('input', () => {
    render()
    count()
  })
  dialog.addEventListener('close', remember)
  // A click in the list keeps the focus in the field.
  list.addEventListener('mousedown', (e) => e.preventDefault())
  close.addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close())
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step && options.length) activate((active + step + options.length) % options.length)
    else if (e.key === 'Enter') choose(active, e.ctrlKey || e.metaKey)
    else return
    e.preventDefault()
  })

  return (current: App, query: string) => {
    if (dialog.open) return dialog.close()
    app = current
    // The drawer would stay in the way of what a command does.
    document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
    // A menu gives the focus back to its button, which can take it back from here.
    document.querySelector<HTMLElement>('.menu:popover-open')?.hidePopover()
    spokenHint.textContent = `${app.MAC ? 'Command' : 'Control'} Enter opens a dot in a new tab`
    const kept = !query && Date.now() - left.time < KEEP_MS
    input.value = kept ? left.query : query
    dialog.showModal()
    render(kept ? left.key : '')
    // So that typing starts a new search.
    if (kept) input.select()
  }
}

let toggle: ReturnType<typeof createPalette> | undefined
/** Opens the palette, or closes it if it is open. */
export const openPalette = (app: App, query: string) => (toggle ??= createPalette())(app, query)
