// The dots: the recent ones and the recent commands, and one search through them, their code and all commands, or
// only commands after a ">". In a modal dialog, so the browser keeps the page behind it as it is, takes
// Escape and Back, and returns the focus. The search is a combobox: the focus stays in the field.
import type { App } from './commands'
import { FIELDS, LABELS, type Dot } from '@dotsixteen/dot/dot'
import { closeMore, markdown, toggleVisibility } from './copied'
import { collapse, closeOutside, element, glide, icon, style, text } from './element'
import { showErrors } from './errors'
import { openFile, pickFile, saveHtml } from './files'
import { addFormatting, formatCode } from './formatting'
import { ICONS } from './icons'
import { toggleComment, type Language } from '@dotsixteen/dot/editor/keys'
import { helpTyping } from './keyboard'
import { addKnobs } from './knob'
import { checkForUpdate, keepOffline, offerUpdate } from './offline'
import { addOptions } from './options'
import { addValueHints } from './pieces'
import css from './palette.css?inline'
import { draw } from './picture'
import { addReplay, canReplay, endReplay, playReplay } from './replay'
import { addShortcuts, hintOf, openShortcuts, shortcutsOn, withMod } from './shortcuts'
import { applyTheme, currentTheme, type Theme } from './theme'
import { watchSlowInteractions } from '@dotsixteen/dot/slow'
import { version } from '../../../../package.json'
import { deleteDot, dotUrl, isPublicDot, isSignedIn, linkOf, recentDots, savedAccount } from './dots'
import { currentDot, previewLink } from './store'
import { tintAsApp } from './tint'
import { isStill, transition } from './transition'
import { MAC, locOf } from './ui'
import { decodeDot } from '@dotsixteen/dot/codec'

export { betterLink, offerMore } from './copied'

const loadAttachments = () => import('./attachments')
const isImageFile = (file: File) => file.type === 'image/jpeg' || file.type === 'image/svg+xml' || /\.(jpe?g|svg)$/i.test(file.name)

/** All that the editors can do without at the start. */
export function addExtras(app: App) {
  if (app.session.dot.files?.length) void loadAttachments().then((m) => m.mountAttachments(app))
  addReplay(app, addKnobs(app))
  addOptions(app)
  addValueHints()
  addFormatting(app, endReplay)
  addShortcuts()
  helpTyping()
  showErrors(app)
  watchSlowInteractions()
  keepOffline()
  dispatchEvent(new Event('repaint'))
}

/** For files that were dropped on the page: HTML opens a new dot, JPEG/SVG attaches to this dot. */
export function openDropped(app: App, files: File[]) {
  const html = files.find((f) => /\.html?$/i.test(f.name) || f.type === 'text/html')
  const images = files.filter(isImageFile)
  if (images.length && !html) {
    return void loadAttachments().then((m) => {
      m.mountAttachments(app)
      return m.attachImages(app, images)
    })
  }
  arrive()
  if (html) return void openFile(app.session, html)
  return void openFile(app.session, files[0])
}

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
/** How many commands are above the dots, after New dot. */
const RECENT = 3
/** Until others have been used. */
const COMMON = ['Copy link', 'Format code', 'Save as HTML']
/** Not among the recent commands: these are always there, next to what they are for. */
const FIXED = ['New dot', 'Fork', 'Delete this dot']
const LOGIN = 'Log in with AT Protocol'
const GITHUB = 'https://github.com/fgeierst/dotsixteen'

const THEMES: Record<Theme, { title: string; option: string; icon: string }> = {
  system: { title: 'Theme like my device', option: 'Like my device', icon: 'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M8 21h8M12 17v4' },
  light: { title: 'Light theme', option: 'Light', icon: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4' },
  dark: { title: 'Dark theme', option: 'Dark', icon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.500 10.500' },
}

const codeOf = (dot: Dot): Code[] => FIELDS.map((f) => ({ label: LABELS[f], text: dot[f], lower: dot[f].toLowerCase() }))

/** The code of the recent dots, by id. Unpacked when it is first needed, and again when a dot has changed. */
const unpacked = new Map<string, { url: string; code: Code[]; dot: Dot | null }>()

const isStale = (id: string) => unpacked.get(id)?.url !== linkOf(id)

async function unpackDot(id: string): Promise<{ code: Code[]; dot: Dot | null }> {
  const link = linkOf(id)
  const known = unpacked.get(id)
  if (!link || known?.url === link) return { code: known?.code ?? [], dot: known?.dot ?? null }
  const dot = await decodeDot(link).catch(() => null) // Damaged: only its title is found.
  const code = dot ? codeOf(dot) : []
  unpacked.set(id, { url: link, code, dot })
  return { code, dot }
}
const unpack = (id: string) => unpackDot(id).then((r) => r.code)

const UNITS = [['day', 86_400_000], ['hour', 3_600_000], ['minute', 60_000]] as const

/** As Intl.RelativeTimeFormat says it in English. The first use of that takes as long as all else that opens the dots. */
function timeAgo(time: number): string {
  const passed = Date.now() - time
  const [unit, ms] = UNITS.find(([, ms]) => passed >= ms) ?? []
  if (!unit) return 'just now'
  const count = Math.floor(passed / ms!)
  return unit === 'day' && count === 1 ? 'yesterday' : `${count} ${unit}${count > 1 ? 's' : ''} ago`
}

const dotsOf = ({ session }: App): Item[] =>
  recentDots().map(({ id, title, time }) => ({
    key: id,
    title: title || 'Untitled',
    code: unpacked.get(id)?.code,
    hint: id === currentDot() ? 'Open now' : timeAgo(time),
    url: () => dotUrl(id),
    run: () => session.open(id),
  }))

/** Titles, the last used first. */
const usedCommands = (): string[] => {
  try {
    return JSON.parse(localStorage.commands)
  } catch {
    return [] // None yet, or storage is blocked.
  }
}
function rememberCommand(title: string) {
  if (FIXED.includes(title)) return
  try {
    // A few more than are shown, because some are not always there, such as Undo.
    localStorage.commands = JSON.stringify([title, ...usedCommands().filter((t) => t !== title)].slice(0, 2 * RECENT))
  } catch {}
}

/** New dot, and those that were used last. */
function recentCommands(app: App): Item[] {
  const all = commandsOf(app)
  const titles = new Set([...usedCommands(), ...COMMON])
  const recent = [...titles].flatMap((title) => all.find((c) => c.title === title) ?? [])
  return [all[0], ...recent.slice(0, RECENT)]
}

const isKept = () => recentDots().some(({ id }) => id === currentDot())

const commandsOf = (app: App): Item[] => {
  const { history, session, layout, tell, move } = app
  const { last } = history.state
  const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
  const done = (message: string | void) => message && tell(message)
  const theme = (to: Theme) => ({ title: THEMES[to].title, icon: THEMES[to].icon, words: 'theme: switch appearance color mode', run: () => (switchTheme(to), tell(`Theme: ${to}`)) })
  return [
    { title: 'New dot', icon: ICONS.plus, words: 'create', url: () => './', run: () => leave(app) },
    { title: 'Fork', icon: ICONS.copy, words: 'copy duplicate', run: () => fork(app) },
    { title: 'Open HTML file…', icon: ICONS.open, words: 'load import upload', run: () => pickFile(session) },
    { title: 'Upload image…', icon: ICONS.plus, words: 'attach file jpeg jpg svg picture photo', run: () => void loadAttachments().then((m) => { m.mountAttachments(app); m.pickImages(app) }) },
    { title: 'Copy link', icon: ICONS.link, words: 'share url', run: () => find('.copy').click() },
    { title: 'Open result in a new tab', icon: ICONS.out, words: 'preview', url: previewLink, run: () => open(previewLink(), '_blank', 'noopener') },
    { title: 'Save as HTML', icon: ICONS.save, words: 'download export file', run: () => done(saveHtml(session)) },
    { title: 'Copy as Markdown', icon: ICONS.copy, words: 'export share', run: () => markdown(app) },
    ...(history.can('undo') ? [{ title: 'Undo', icon: ICONS.undo, hint: withMod('Z'), run: () => move('undo') }] : []),
    ...(history.can('redo') ? [{ title: 'Redo', icon: ICONS.redo, hint: MAC ? '⇧ ⌘ Z' : 'Shift Ctrl Z', run: () => move('redo') }] : []),
    ...(canReplay() ? [{ title: 'Replay', icon: ICONS.play, words: 'play session time history', run: playReplay }] : []),
    ...(isSignedIn() && isPublicDot(currentDot())
      ? [{ title: 'Keep only in this browser', icon: ICONS.account, words: 'unpublish private local browser remove atproto account', run: () => void toggleVisibility(app, false) }]
      : [{ title: 'Make public', icon: ICONS.account, words: 'publish share short link atproto account sync replay', run: () => void toggleVisibility(app, true) }]),
    { title: 'Format code', icon: ICONS.lines, hint: hintOf('S'), words: 'tidy beautify prettier indent clean', run: () => formatCode(app) },
    ...(last && find('main').dataset.view !== 'result' ? [{ title: 'Comment lines', icon: ICONS.comment, hint: hintOf('/'), words: 'uncomment toggle out disable', run: () => toggleComment(history.state.areas.get(last)!, last as Language) }] : []),
    { title: 'Rename this dot', icon: ICONS.pencil, words: 'title', run: () => find<HTMLInputElement>('.title').select() },
    ...(isKept() ? [{ title: 'Delete this dot', icon: ICONS.trash, words: 'remove trash', run: () => deleteThis(app) }] : []),
    { title: find('main').dataset.view === 'result' ? 'View source' : 'Hide source', icon: ICONS.go, hint: hintOf('U'), words: 'view code result enlarge full alone toggle', run: layout.viewSource },
    theme('system'),
    theme('light'),
    theme('dark'),
    { title: 'Keyboard shortcuts', icon: ICONS.keyboard, words: 'keys hotkeys help accessibility screen reader turn off disable', run: () => openShortcuts(session.report) },
    { title: isSignedIn() ? 'Your account' : LOGIN, icon: ICONS.account, words: 'atproto bluesky sign in sign out logout sync publish account', run: () => app.account() },
  ]
}

/** Goes on in a copy, which begins its own undo steps. */
async function fork({ history, session, showTitle, tell, setPublic }: App) {
  const name = await session.fork()
  if (!name) return ''
  setPublic(false)
  const [sum] = JSON.parse(history.save())
  history.hold()
  history.load(JSON.stringify([sum, [], []]))
  tell(`Forked: this is now ${showTitle(name)}`)
  return name
}

const switchTheme = (to: Theme) => transition('theme', () => {
  applyTheme(to)
  tintAsApp()
})

/** From where the result grows out of a picture of it. */
function placeOf(picture: Element) {
  const result = document.querySelector('#result')!.getBoundingClientRect()
  const { left, top, width } = picture.getBoundingClientRect()
  return width && result.width ? `translate(${left - result.left}px,${top - result.top}px)scale(${width / result.width})` : ''
}

/** The next page begins where this one was: with the picture that was clicked, or from below. index.html and app.css do it. */
function arrive(picture?: Element) {
  const from = isStill() ? '' : picture ? placeOf(picture) : 'translateY(100%)'
  if (!from) return
  // Only if the page really goes: the last edits may not fit.
  addEventListener('pagehide', () => {
    try {
      sessionStorage.from = from
    } catch {} // Blocked.
  }, { signal: AbortSignal.timeout(2000) })
}

/** To a new dot. Saves the last edits first, and stays if they do not fit. */
async function leave({ session }: App) {
  arrive()
  if (await session.saveAll()) location.href = './'
}

/** Goes on in a new dot. Back returns to this one: its link is still in the history of the tab. */
async function deleteThis({ session }: App) {
  arrive()
  // So that no save is left that would bring it back.
  await session.save()
  deleteDot(currentDot())
  location.href = './'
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
  const groups = [...(onlyCommands ? [] : [{ name: 'Dots', items: dotsOf(app) }]), commands]
    .map(({ name, items }) => {
      const scored = items.map((item) => ({ item, score: score(item, terms) })).filter((s) => s.score < Infinity).sort((a, b) => a.score - b.score)
      return { name, items: scored.map((s) => (s.score === 4 ? { ...s.item, snippet: snippetOf(s.item, terms) } : s.item)), best: scored[0]?.score }
    })
    .filter((g) => g.items.length)
    .sort((a, b) => a.best - b.best)
  return { terms, groups }
}

/** The title, with what was typed in bold. As text: titles come from links, which anyone can write. */
function highlight(title: string, terms: string[], className = 'hit') {
  const span = element('span', { className })
  if (!terms.length) return span.append(text(title)), span
  const pattern = new RegExp(`(${terms.map((t) => RegExp.escape(t)).join('|')})`, 'i')
  title.split(pattern).forEach((part, i) => part && span.append(i % 2 ? element('b', {}, part) : text(part)))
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
  closeOutside(dialog)
  const input = element('input', { id: 'palette-search', type: 'text', autocomplete: 'off', spellcheck: false, role: 'combobox', ariaAutoComplete: 'list', ariaExpanded: 'false' })
  input.setAttribute('aria-controls', 'palette-list palette-browse')
  input.setAttribute('aria-describedby', 'palette-hint')
  const label = element('label', { htmlFor: input.id }, 'Search dots and commands')
  const keys = element('kbd')
  const list = element('div', { id: 'palette-list', role: 'listbox', ariaLabel: 'Results', tabIndex: -1 }) // Else Tab stops there, because it scrolls.
  const empty = element('p', { className: 'empty', role: 'status' })
  const hint = element('p', { id: 'palette-hint', hidden: true })
  const section = (name: string, ...note: HTMLElement[]) => {
    const rows = element('ul')
    return { rows, el: element('section', { className: name.toLowerCase(), ariaLabel: name }, element('div', { className: 'heading' }, element('h2', {}, name), ...note), rows) }
  }
  // What to type for commands alone.
  const commands = section('Commands', element('span', { ariaHidden: 'true', title: 'Type > to search only commands' }, '>'))
  const where = element('span')
  const recent = section('Dots', where)
  const none = element('p', {}, 'Dots you edit show up here.')
  const browse = element('div', { id: 'palette-browse', className: 'browse' }, commands.el, recent.el, none, createEnd(() => app, () => close()))
  /** What was deleted since the dots were opened. Undo goes back one by one. */
  const deleted: { title: string; undo: () => boolean }[] = []
  /** When the rows have moved up after that. */
  let settled = 0
  const bin = element('p', { className: 'deleted', hidden: true }, element('span'), element('button', { type: 'button', className: 'restore' }, 'Undo'))
  const showDeleted = () => {
    const title = deleted.at(-1)?.title
    bin.hidden = title === undefined
    bin.firstChild!.textContent = `Deleted ${title}`
    bin.querySelector('button')!.ariaLabel = `Undo deleting ${title}`
  }
  bin.querySelector('button')!.addEventListener('click', () => {
    const last = deleted.at(-1)!
    if (!last.undo()) return void (bin.firstChild!.textContent = `No room to bring back ${last.title}`)
    deleted.pop()
    showDeleted()
  })
  const exit = element('button', { type: 'button', className: 'key close', ariaLabel: 'Close dots', title: 'Close' }, icon(ICONS.close))
  const close = () => dialog.close()
  exit.addEventListener('click', close)
  // The search is first, so that Tab goes from there to what it is for. On touch screens it is shown at the bottom.
  // The bar, which has the other heading, is hidden.
  dialog.append(element('h1', {}, 'Dots'), element('search', {}, label, exit, element('div', { className: 'field' }, input, keys)), list, empty, hint, browse, bin)
  document.querySelector('main')!.before(dialog)

  // Pictures are drawn when they come into view, one after the other.
  const code = new WeakMap<Element, () => { code: Code[]; files?: Dot['files'] } | Promise<{ code: Code[]; files?: Dot['files'] }>>()
  let drawing = Promise.resolve()
  const seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      seen.unobserve(target)
      drawing = drawing.then(async () => {
        const { code: found, files } = await code.get(target)!()
        if (!found.length || !target.isConnected) return
        const [html, css, js] = found.map((c) => c.text)
        const locEl = target.parentElement!.querySelector<HTMLElement>('.loc')!
        const loc = locOf({ html, css, js })
        locEl.textContent = locEl.dataset.public ? (loc ? `Public · ${loc}` : 'Public') : loc
        await draw(target as HTMLElement, { html, css, js, files })
      })
    }
  }, { scrollMargin: '100px' } as IntersectionObserverInit)
  const picture = (of: () => { code: Code[]; files?: Dot['files'] } | Promise<{ code: Code[]; files?: Dot['files'] }>) => {
    const el = element('span', { className: 'picture', ariaHidden: 'true' })
    code.set(el, of)
    seen.observe(el)
    return el
  }

  /** On the right of a dot: when it was edited, and below that `Public · N lines` (or `N lines`), all in uniform muted text. */
  const facts = (when: string | HTMLElement, pub = false) => {
    const loc = element('span', { className: 'loc' }, pub ? 'Public' : '')
    if (pub) loc.dataset.public = '1'
    return element('span', { className: 'hint facts' }, when, loc)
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

  /** Before anything is typed, the rows take the place of the options: the arrow keys go through them, and Enter takes one. */
  const tiles = () => [...browse.querySelectorAll<HTMLElement>('.tile')]
  let tileIds = 0
  const selectTile = (tile?: HTMLElement) => {
    browse.querySelector('[data-selected]')?.removeAttribute('data-selected')
    if (!tile) return
    tile.toggleAttribute('data-selected', true)
    input.setAttribute('aria-activedescendant', (tile.id ||= `palette-tile-${++tileIds}`))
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
    const pic = options[index].querySelector('.picture')
    if (!url && pic) arrive(pic)
    // Closing first gives the focus back, so that a command can move it.
    close()
    if (item.icon) rememberCommand(item.title)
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
    const dots = recentDots()
    for (const id of unpacked.keys()) if (!dots.some((d) => d.id === id)) unpacked.delete(id)
    for (const { id } of dots) await unpack(id)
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
      const here = !!id && id === currentDot()
      option = element('div', { id: `palette-${encodeURIComponent(key)}`, role: 'option' }, path ? icon(path) : picture(() => unpackDot(id!).then(({ code, dot }) => ({ code, files: dot?.files }))), element('span', { className: 'text' }))
      if (here) option.ariaCurrent = 'page'
      if (hint) option.append(path ? element('span', { className: 'hint' }, hint) : facts(hint, isSignedIn() && isPublicDot(id!)))
      known.set(key, option)
    }
    return option
  }

  /** Selects the item with this key, or else the first. */
  const search = (key = '') => {
    if (!unpacking && /^\s*[^\s>]/.test(input.value) && recentDots().some(({ id }) => isStale(id))) void searchCode()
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
    const none = items.length || !searching ? '' : unpacking ? 'Searching…' : `No dot or command matches “${input.value.trim()}”`
    if (empty.textContent !== none) empty.textContent = none
    active = 0
    activate(Math.max(0, items.findIndex((item) => keyOf(item) === key)))
    selectTile(searching ? undefined : tiles()[0])
  }

  /** The recent commands, this dot, and the others. They look like the results of the search. */
  const showTiles = () => {
    const { session } = app
    const tile = (pic: Element, title: string, run: () => unknown, url: () => string | undefined, ...rest: HTMLElement[]) => {
      const button = element('button', { type: 'button', className: 'tile' }, pic, element('span', { className: 'text' }, highlight(title, [])), ...rest)
      button.addEventListener('click', (e) => {
        const to = (e.ctrlKey || e.metaKey) && url()
        if (to) return open(to, '_blank', 'noopener')
        if (!button.ariaCurrent && pic.matches('.picture')) arrive(pic)
        close()
        void run()
      })
      return button
    }
    commands.rows.replaceChildren(...recentCommands(app).map(({ title, icon: path, hint, url, run }) => {
      const used = () => (rememberCommand(title), run())
      return element('li', {}, tile(icon(path!), title, used, () => url?.(), ...(hint ? [element('span', { className: 'hint' }, hint)] : [])))
    }))
    const remover = (title: string, run: () => void) => {
      const button = element('button', { type: 'button', ariaLabel: `Delete ${title}` }, 'Delete')
      button.addEventListener('click', run)
      return button
    }
    const actions = (...buttons: HTMLElement[]) => element('div', { className: 'actions' }, ...buttons)
    /** Without a question before it. Until the dots are closed, the line below the list can bring it back. */
    const removable = (id: string, title: string, button: HTMLElement) => {
      const row = element('li', {}, button, actions(remover(title, () => {
        // The next row comes under the pointer: a double click must not delete that too.
        if (performance.now() < settled) return
        const restore = deleteDot(id)
        if (!restore) return
        const spot = new Comment()
        row.before(spot)
        row.inert = true
        const moving = collapse(row)
        if (moving) {
          settled = performance.now() + 500
          moving.onfinish = () => row.remove()
        } else row.remove()
        deleted.push({
          title,
          undo() {
            if (!restore()) return false
            for (const animation of row.getAnimations({ subtree: true })) animation.cancel()
            spot.replaceWith(row)
            row.inert = false
            settled = 0
            collapse(row, true)
            button.focus()
            return true
          },
        })
        showDeleted()
        bin.querySelector('button')!.focus()
      })))
      return row
    }
    /** The fork is made at once. Then its row is seen twice: the original slides out from under it, and the number counts up. Only then it opens. */
    const double = async (row: HTMLElement, original: HTMLElement) => {
      recent.rows.inert = true
      const name = await fork(app)
      if (!name || !dialog.open || !row.isConnected) return close()
      const easing = glide()
      const [, start, number, end] = /^(.*?)(\d+)(\D*)$/.exec(name)!
      const count = element('span', { className: 'count' }, element('span', {}, number))
      row.querySelector('.text')!.replaceChildren(start, count, end)
      count.firstElementChild!.animate({ translate: ['0 110%', '0'] }, { duration: 250, delay: 100, easing, fill: 'backwards' })
      row.after(original)
      const height = original.offsetHeight
      original.animate({ height: ['0px', `${height}px`], overflow: ['clip', 'clip'] }, { duration: 300, easing })
      for (const part of original.children) part.animate({ translate: [`0 ${-height}px`, '0'] }, { duration: 300, easing })
      let skipped = false
      const skip = () => {
        skipped = true
        close()
      }
      // Any input goes on at once, and is meant for the page below.
      const waiting = new AbortController()
      for (const type of ['keydown', 'pointerdown']) addEventListener(type, skip, { capture: true, once: true, signal: waiting.signal })
      await new Promise((done) => setTimeout(done, 400))
      waiting.abort()
      if (skipped || !dialog.open) return
      const transform = placeOf(row.querySelector('.picture')!)
      close()
      if (transform) document.querySelector('#result')!.animate([transform, 'none'].map((transform) => ({ transform, transformOrigin: '0 0', zIndex: 4 })), { duration: 300, easing })
    }
    const rows: HTMLElement[] = []
    const dots = recentDots()
    const here = dots.find(({ id }) => id === currentDot())
    if (here || FIELDS.some((f) => session.dot[f].trim())) {
      const current = tile(picture(() => ({ code: codeOf(session.dot), files: session.dot.files })), session.dot.title || 'Untitled', () => {}, () => undefined, facts('Open now', isSignedIn() && isPublicDot(currentDot())))
      current.ariaCurrent = 'page'
      const copy = element('button', { type: 'button', title: 'Continue in a copy' }, 'Fork')
      copy.addEventListener('click', () => {
        if (isStill()) {
          close()
          return void fork(app)
        }
        const original = element('li', { inert: true }, tile(picture(() => ({ code: codeOf(session.dot), files: session.dot.files })), session.dot.title || 'Untitled', () => {}, () => undefined, facts(here ? timeAgo(here.time) : '')), actions(element('button', {}, 'Delete')))
        void double(copy.closest('li')!, original)
      })
      const remove = remover(session.dot.title || 'Untitled', () => {
        close()
        void deleteThis(app)
      })
      remove.title = 'Delete, and start a new dot'
      rows.push(element('li', {}, current, actions(copy, ...(here ? [remove] : []))))
    }
    for (const { id, title, time } of dots) {
      if (id === currentDot()) continue
      const when = element('time', { dateTime: new Date(time).toISOString() }, timeAgo(time))
      rows.push(removable(id, title || 'Untitled', tile(picture(() => unpackDot(id).then(({ code, dot }) => ({ code, files: dot?.files }))), title || 'Untitled', () => session.open(id), () => dotUrl(id), facts(when, isSignedIn() && isPublicDot(id)))))
    }
    recent.rows.replaceChildren(...rows)
    none.hidden = !!dots.length
    browse.querySelector('select')!.value = currentTheme()
    where.textContent = isSignedIn() ? '' : 'Kept only in this browser'
    browse.querySelector('.login')!.textContent = isSignedIn() ? nameOf() : LOGIN
    browse.querySelector('.sync')!.textContent = app.syncing
    keys.textContent = hintOf('K') ?? ''
    hint.textContent = shortcutsOn() ? `${MAC ? 'Command' : 'Control'} Enter opens a dot in a new tab` : ''
  }

  addEventListener('sync', () => (browse.querySelector('.sync')!.textContent = app?.syncing ?? ''))
  addEventListener('synced', () => {
    if (!dialog.open) return
    // Not under the finger of someone who is about to delete one, or to bring it back.
    if (recent.rows.contains(document.activeElement) || recent.rows.inert || deleted.length) return
    showTiles()
    if (!browse.hidden) selectTile(tiles()[0])
  })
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
    recent.rows.replaceChildren()
    deleted.length = settled = 0
    recent.rows.inert = false
    showDeleted()
  })
  // A click in the list keeps the focus in the field.
  list.addEventListener('mousedown', (e) => e.preventDefault())
  list.addEventListener('click', (e) => choose(options.indexOf((e.target as Element).closest<HTMLElement>('[role=option]')!), e.ctrlKey || e.metaKey))
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    const rows = browse.hidden ? [] : tiles()
    const at = rows.findIndex((tile) => tile.hasAttribute('data-selected'))
    if (step && rows.length) {
      const to = rows[at < 0 ? 0 : (at + step + rows.length) % rows.length]
      selectTile(to)
      // The first one brings its heading along.
      if (to === rows[0]) browse.scrollTop = 0
      else to.scrollIntoView({ block: 'nearest' })
    } else if (step && options.length) activate((active + step + options.length) % options.length)
    // As a click, so that Ctrl opens a dot in a new tab here too.
    else if (e.key === 'Enter' && rows[at]) rows[at].dispatchEvent(new MouseEvent('click', { ctrlKey: e.ctrlKey, metaKey: e.metaKey }))
    else if (e.key === 'Enter') choose(active, e.ctrlKey || e.metaKey)
    else return
    e.preventDefault()
  })

  return (current: App, query: string, byKey: boolean) => {
    if (dialog.open) return close()
    endReplay()
    app = current
    const kept = byKey && !query && Date.now() - left.time < KEEP_MS
    input.value = kept ? left.query : query
    showTiles()
    // Gives the focus back to its button, which can take it back from here.
    closeMore()
    dialog.showModal()
    checkForUpdate()
    search(kept ? left.key : '')
    // On a touch screen the search would open the keyboard, over the pictures.
    ;(byKey || matchMedia('(pointer: fine)').matches ? input : dialog).focus()
    // So that typing starts a new search.
    if (kept) input.select()
  }
}

const nameOf = () => `@${savedAccount()!.handle}`

/** Below the pictures, for what is seldom needed. The theme is only here and in the search. */
function createEnd(app: () => App, close: () => void) {
  const login = element('button', { type: 'button', className: 'login' })
  login.addEventListener('click', () => {
    close()
    app().account()
  })
  const commit = document.querySelector<HTMLMetaElement>('meta[name="build-commit"]')?.content
  const releaseVersion = import.meta.env.VITE_APP_VERSION?.trim() || version
  const tag = `v${releaseVersion.replace(/^v/, '')}`
  const build = element('a', {
    className: 'version',
    href: commit ? `${GITHUB}/commit/${commit}` : `${GITHUB}/releases/tag/${tag}`,
  }, commit ? commit.slice(0, 7) : `v${releaseVersion.replace(/^v/, '').replace(/\.0$/, '')}`)
  const update = element('button', { type: 'button', className: 'update', hidden: true }, 'Update')
  offerUpdate(update, () => app().session.saveAll())
  const end = element('div', { className: 'end' },
    createThemeSelect(), element('a', { href: GITHUB }, 'GitHub'),
    build, update,
    login, element('span', { className: 'sync', role: 'status' }))
  const hosting = import.meta.env.VITE_HOSTING?.trim()
  if (hosting) end.insertBefore(element('span', { className: 'hosting' }, hosting), login)
  return end
}

function createThemeSelect() {
  const select = element('select', {}, ...Object.entries(THEMES).map(([value, { option }]) => element('option', { value }, option)))
  select.addEventListener('change', () => switchTheme(select.value as Theme))
  return element('label', {}, 'Theme', select)
}

let toggle: ReturnType<typeof createDots> | undefined
/** Opens the dots, or closes them if they are open. */
export const toggleDots = (app: App, query: string, byKey: boolean) => (toggle ??= createDots())(app, query, byKey)
