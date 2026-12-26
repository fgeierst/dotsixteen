// The dots: the recent ones and the recent commands, and one search through them, their code, all commands and MDN, or
// only commands after a ">", or only MDN after a "?". In a modal dialog, so the browser keeps the page behind it as it is, takes
// Escape and Back, and returns the focus. The search is a combobox: the focus stays in the field.
// Also what is offered after copying the link, because those are commands too.
import type { App } from './commands'
import type { Dot, Field } from '@dotsixteen/dot/dot'
import { element, icon, style, text } from './element'
import { showErrors } from './errors'
import { copyMarkdown, openFile, pickFile, saveHtml } from './files'
import { addFormatting, formatCode } from './formatting'
import { helpTyping } from './keyboard'
import { lookUp, type Word } from './lookup'
import { areaOf, pageUrl, searchPages } from './mdn'
import { addKnobs } from './knob'
import { keepOffline } from './offline'
import { addOptions } from './options'
import css from './palette.css?inline'
import { qrCode } from './qr'
import { addReplay, canReplay, endReplay, playReplay, replayLink } from './replay'
import { isShared, share } from './sharing'
import { applyTheme, currentTheme, type Theme } from './theme'
import { watchSlowInteractions } from '@dotsixteen/dot/slow'
import { version } from '../../../../package.json'

/** All that the editors can do without at the start. */
export function addExtras(app: App) {
  addReplay(app, addKnobs(app))
  addOptions(app)
  addFormatting(app, endReplay)
  helpTyping(app)
  followCaret()
  showErrors(app)
  watchSlowInteractions()
  keepOffline()
  dispatchEvent(new Event('repaint'))
}

/** For a file that was dropped on the page. */
export const openDropped = ({ session }: App, file: File) => openFile(session, file)

/** `lower` is what gets searched. */
type Code = { label: string; text: string; lower: string }
type Item = {
  title: string
  /** Finds it again when the list changes. The title, if missing. */
  key?: string
  /** Of a command or a page of MDN. Dots have a picture. */
  icon?: string
  /** Of MDN, so not one of the recent commands. */
  page?: boolean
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
/** MDN is asked in a pause, not for every letter. */
const ASK_DELAY = 150
/** How many commands are above the dots, after New dot. */
const RECENT = 3
/** Until others have been used. */
const COMMON = ['Copy link', 'Format code', 'Save as HTML']
/** Not among the recent commands: these are always there, next to what they are for. */
const FIXED = ['New dot', 'Fork', 'Delete this dot']
const LOGIN = 'Log in with AT Protocol'
const GITHUB = 'https://github.com/fgeierst/dotsixteen'

const ICONS = {
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  copy: 'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2',
  open: 'M12 15V3M7 8l5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  out: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  account: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18',
  save: 'M12 3v12M7 10l5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  send: 'M12 15V3M8 6l4-4 4 4M6 10H5v11h14V10h-1',
  size: 'M12 4v16M8 8l-4 4 4 4M16 8l4 4-4 4',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  play: 'M7 4v16l13-8z',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  go: 'M5 12h14M13 6l6 6-6 6',
  book: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14',
  lines: 'M4 5h16M9 10h11M9 15h11M4 20h16',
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

const UNITS = [['day', 86_400_000], ['hour', 3_600_000], ['minute', 60_000]] as const

/** As Intl.RelativeTimeFormat says it in English. The first use of that takes as long as all else that opens the dots. */
function timeAgo(time: number): string {
  const passed = Date.now() - time
  const [unit, ms] = UNITS.find(([, ms]) => passed >= ms) ?? []
  if (!unit) return 'just now'
  const count = Math.floor(passed / ms!)
  return unit === 'day' && count === 1 ? 'yesterday' : `${count} ${unit}${count > 1 ? 's' : ''} ago`
}

const dotsOf = ({ recentDots, currentDot, dotUrl, session }: App): Item[] =>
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

const isKept = ({ currentDot, recentDots }: App) => recentDots().some(({ id }) => id === currentDot())

const commandsOf = (app: App): Item[] => {
  const { FIELDS, LABELS, MAC, history, session, layout, tell, move, previewLink } = app
  const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
  const done = (message: string | void) => message && tell(message)
  /** Moves the divider by keys: it knows its limits, and saves. Without dragging: for voice control, and for hands that cannot. */
  const enlarge = (name: string, wide: string, tall: string) => {
    const divider = find('[role=separator]')
    if (!divider.checkVisibility() || find('main').dataset.view === 'result') return []
    const key = divider.ariaOrientation === 'vertical' ? wide : tall
    return [{ title: `Enlarge ${name}`, icon: ICONS.size, words: 'resize bigger wider taller grow', run: () => {
      for (let i = 0; i < 2; i++) divider.dispatchEvent(new KeyboardEvent('keydown', { key }))
      tell(`${name} enlarged`)
    } }]
  }
  const theme = (to: Theme) => ({ title: THEMES[to].title, icon: THEMES[to].icon, words: 'theme: switch appearance color mode', run: () => (switchTheme(app, to), tell(`Theme: ${to}`)) })
  return [
    { title: 'New dot', icon: ICONS.plus, words: 'create', url: () => './', run: () => leave(app) },
    { title: 'Fork', icon: ICONS.copy, words: 'copy duplicate', run: () => fork(app) },
    { title: 'Open HTML file…', icon: ICONS.open, words: 'load import upload', run: () => pickFile(session) },
    { title: 'Copy link', icon: ICONS.link, words: 'share url', run: () => find('.copy').click() },
    { title: 'Open result in a new tab', icon: ICONS.out, words: 'preview', url: previewLink, run: () => open(previewLink(), '_blank', 'noopener') },
    { title: 'Save as HTML', icon: ICONS.save, words: 'download export file', run: () => done(saveHtml(session)) },
    { title: 'Copy as Markdown', icon: ICONS.copy, words: 'export share', run: () => markdown(app) },
    ...(history.can('undo') ? [{ title: 'Undo', icon: ICONS.undo, hint: MAC ? '⌘ Z' : 'Ctrl Z', run: () => move('undo') }] : []),
    ...(history.can('redo') ? [{ title: 'Redo', icon: ICONS.redo, hint: MAC ? '⇧ ⌘ Z' : 'Shift Ctrl Z', run: () => move('redo') }] : []),
    ...(canReplay() ? [{ title: 'Replay', icon: ICONS.play, words: 'play session time history', run: playReplay }] : []),
    ...(hasReplay(app) ? [isShared(app.currentDot())
      ? { title: 'Stop sharing replay', icon: ICONS.undo, words: 'undo steps history deleted text private privacy off disable link account atproto', run: () => setSharing(app, false) }
      : { title: 'Share replay', icon: ICONS.undo, words: 'undo steps history on enable link account atproto', run: () => setSharing(app, true) }] : []),
    { title: 'Format code', icon: ICONS.lines, hint: MAC ? '⌘ S' : 'Ctrl S', words: 'tidy beautify prettier indent clean', run: () => formatCode(app) },
    { title: 'Rename this dot', icon: ICONS.pencil, words: 'title', run: () => find<HTMLInputElement>('.title').select() },
    ...(isKept(app) ? [{ title: 'Delete this dot', icon: ICONS.trash, words: 'remove trash', run: () => deleteThis(app) }] : []),
    ...FIELDS.map((f) => ({ title: `Go to ${LABELS[f]}`, icon: ICONS.go, words: 'focus', run: () => layout.go(f, true) })),
    { title: 'Go to Result', icon: ICONS.go, words: 'focus', run: () => layout.go('result', true) },
    ...enlarge('code', 'ArrowRight', 'ArrowUp'),
    ...enlarge('result', 'ArrowLeft', 'ArrowDown'),
    theme('system'),
    theme('light'),
    theme('dark'),
    { title: app.isSignedIn() ? 'Your account' : LOGIN, icon: ICONS.account, words: 'atproto bluesky sign in sign out logout sync publish account', run: () => app.account() },
    { title: 'dotsixteen on GitHub', icon: ICONS.out, words: 'source about', run: () => open(GITHUB, '_blank', 'noopener') },
  ]
}

/** Goes on in a copy, which begins its own undo steps. */
async function fork({ history, session, showTitle, tell }: App) {
  const name = await session.fork()
  if (!name) return
  const [sum] = JSON.parse(history.save())
  history.hold()
  history.load(JSON.stringify([sum, [], []]))
  tell(`Forked: this is now ${showTitle(name)}`)
}

/** Whether this dot has steps of one's own to share, or its record has some. */
const hasReplay = ({ currentDot, history, loadSource }: App) => !!history.can('undo') || !!loadSource(currentDot())?.replay

function setSharing(app: App, on: boolean) {
  if (!share(app.currentDot(), on)) return app.session.report('Not changed: the browser does not allow storage'), false
  app.tell(on ? 'This dot is shared with its replay' : 'This dot is shared without its replay')
  return true
}
/** What sharing the replay means. The same whether it is on or off. */
const meaning = ({ history, isSignedIn }: App) => {
  const count = history.can('undo')
  const steps = count ? `your ${count} ${count === 1 ? 'step' : 'steps'}` : 'how you made it'
  return isSignedIn()
    ? `Stores ${steps} in your AT Protocol account. Everyone can then watch, not only those with the link.`
    : `Whoever has the link can then watch ${steps}.`
}

const switchTheme = ({ transition, tintAsApp }: App, to: Theme) => transition('theme', () => {
  applyTheme(to)
  tintAsApp()
})

/** To a new dot. Saves the last edits first, and stays if they do not fit. */
async function leave({ session }: App) {
  if (await session.saveAll()) location.href = './'
}

/** Goes on in a new dot. Back returns to this one: its link is still in the history of the tab. */
async function deleteThis({ session, deleteDot, currentDot }: App) {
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

/** The editor that was typed in last. The logo takes the focus from it. */
let editor: HTMLTextAreaElement | undefined
const follow = (el: EventTarget | null) => {
  if (el instanceof HTMLTextAreaElement && el.matches('.code textarea')) editor = el
}
const followCaret = () => {
  follow(document.activeElement)
  addEventListener('focusin', ({ target }) => follow(target))
}
/** What MDN has on the word at the caret. */
function atCaret(): Word | undefined {
  follow(document.activeElement)
  if (!editor?.checkVisibility({ visibilityProperty: true })) return
  return lookUp(editor.closest('section')!.id as Field, editor.value, editor.selectionStart)
}
const pageItem = (app: App, slug: string, title: string, name = title): Item => ({
  key: `mdn:${slug}`,
  title,
  icon: ICONS.book,
  page: true,
  hint: areaOf(slug),
  url: () => pageUrl(slug),
  run: () => app.loadReference().then((m) => m.openPage(app, slug, name)).catch(() => app.session.report('Not loaded: MDN needs a connection')),
})

const termsOf = (value: string) => value.replace(/^\s*[>?]/, '').toLowerCase().split(/\s+/).filter(Boolean)
/** The first letter can say where to search: `>` for commands, `?` for MDN. */
const onlyIn = (value: string) => /^\s*([>?])/.exec(value)?.[1]

/** The matching groups, best first. Equal ones stay in order, so newer dots come before older. MDN is last, because it comes later. */
function find(app: App, value: string, pages: Item[]): { groups: Group[]; terms: string[] } {
  const onlyCommands = onlyIn(value) === '>'
  const terms = termsOf(value)
  const mdn = pages.length ? [{ name: 'MDN', items: pages }] : []
  if (onlyIn(value) === '?') return { terms, groups: mdn }
  const commands = { name: 'Commands', items: commandsOf(app) }
  if (!terms.length) return { terms, groups: onlyCommands ? [commands] : [] }
  const groups = [...(onlyCommands ? [] : [{ name: 'Dots', items: dotsOf(app) }]), commands]
    .map(({ name, items }) => {
      const scored = items.map((item) => ({ item, score: score(item, terms) })).filter((s) => s.score < Infinity).sort((a, b) => a.score - b.score)
      return { name, items: scored.map((s) => (s.score === 4 ? { ...s.item, snippet: snippetOf(s.item, terms) } : s.item)), best: scored[0]?.score }
    })
    .filter((g) => g.items.length)
    .sort((a, b) => a.best - b.best)
  return { terms, groups: onlyCommands ? groups : [...groups, ...mdn] }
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

/** A click outside closes it, also where the browser does not know closedby. The page behind gets no clicks either way. */
function closeOutside(dialog: HTMLDialogElement) {
  dialog.setAttribute('closedby', 'any')
  if (!('closedBy' in HTMLDialogElement.prototype)) dialog.addEventListener('click', ({ target, clientX, clientY }) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    if (target === dialog && (clientX < left || clientX > right || clientY < top || clientY > bottom)) dialog.close()
  })
}

function createDots() {
  dress()

  let app!: App
  let items: Item[] = []
  let options: HTMLElement[] = []
  let active = 0
  let left: { query: string; key: string; time: number; word?: string } = { query: '', key: '', time: 0 }
  /** At the caret, when the dots were opened. */
  let word: Word | undefined
  try {
    left = JSON.parse(sessionStorage.palette)
  } catch {} // Nothing kept yet, or storage is blocked.
  const known = new Map<string, HTMLElement>()

  const dialog = element('dialog', { id: 'dots', ariaLabel: 'Dots', tabIndex: -1 })
  closeOutside(dialog)
  const input = element('input', { id: 'palette-search', type: 'text', autocomplete: 'off', spellcheck: false, role: 'combobox', ariaAutoComplete: 'list', ariaExpanded: 'false' })
  input.setAttribute('aria-controls', 'palette-list')
  input.setAttribute('aria-describedby', 'palette-hint')
  const label = element('label', { htmlFor: input.id }, 'Search dots, commands and MDN')
  const keys = element('kbd')
  const list = element('div', { id: 'palette-list', role: 'listbox', ariaLabel: 'Results', tabIndex: -1 }) // Else Tab stops there, because it scrolls.
  const empty = element('p', { className: 'empty', role: 'status' })
  const hint = element('p', { id: 'palette-hint', hidden: true })
  const section = (name: string, ...note: HTMLElement[]) => {
    const rows = element('ul')
    return { rows, el: element('section', { className: name.toLowerCase(), ariaLabel: name }, element('div', { className: 'heading' }, element('h2', {}, name), ...note), rows) }
  }
  const commands = section('Commands')
  const where = element('span')
  const recent = section('Dots', where)
  const none = element('p', {}, 'Dots you edit show up here.')
  const browse = element('div', { className: 'browse' }, commands.el, recent.el, none, createEnd(() => app, () => close()))
  const exit = element('button', { type: 'button', className: 'key close', ariaLabel: 'Close dots', title: 'Close' }, icon(ICONS.close))
  const close = () => dialog.close()
  exit.addEventListener('click', close)
  // The search is first, so that Tab goes from there to what it is for. On touch screens it is shown at the bottom.
  // The bar, which has the other heading, is hidden.
  dialog.append(element('h1', {}, 'Dots'), element('search', {}, label, exit, element('div', { className: 'field' }, input, keys)), list, empty, hint, browse)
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
    left = { query: input.value, key: keyOf(items[active]), time: Date.now(), word: word?.slug }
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
    if (item.icon && !item.page) rememberCommand(item.title)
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

  /** What MDN found, and for which words. Without items, it could not be asked. */
  let mdn: { query: string; items?: Item[] } = { query: '', items: [] }
  let asking = 0
  /** Enter was pressed before there was anything to open. */
  let eager = false
  const pagesQuery = () => (onlyIn(input.value) === '>' ? '' : termsOf(input.value).join(' '))
  const isAsking = () => pagesQuery().length > 1 && mdn.query !== pagesQuery()
  const askMdn = () => {
    clearTimeout(asking)
    eager = false
    if (!isAsking()) return
    asking = window.setTimeout(async () => {
      const query = pagesQuery()
      const found = await searchPages(query).catch(() => undefined)
      if (!dialog.open || query !== pagesQuery()) return
      mdn = { query, items: found?.map(({ slug, title }) => pageItem(app, slug, title)) }
      search(keyOf(items[active]))
      if (eager && items.length) return choose(0, false)
      if (found?.length) count()
    }, ASK_DELAY)
  }
  /** Until MDN answers, those of the last answer that still match. */
  const pages = () => (pagesQuery().length < 2 ? [] : mdn.items ?? []).filter(({ title }) => !isAsking() || termsOf(input.value).every((t) => title.toLowerCase().includes(t)))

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
    if (!unpacking && /^\s*[^\s>?]/.test(input.value) && app.recentDots().some(({ id }) => isStale(app, id))) void searchCode()
    const { groups, terms } = input.value.trim() || !word ? find(app, input.value, pages()) : { terms: [], groups: [{ name: 'At the caret', items: [pageItem(app, word.slug, word.word)] }] }
    items = groups.flatMap((g) => g.items)
    options = items.map(optionOf)
    arrange(list, groups.map(({ name, items }) => {
      const id = `palette-group-${name.replaceAll(' ', '-')}`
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
    const typed = `“${input.value.trim().replace(/^\?\s*/, '')}”`
    const only = onlyIn(input.value)
    const none = items.length || !searching ? ''
      : only === '?' && pagesQuery().length < 2 ? 'Type what to look up on MDN'
      : unpacking || isAsking() ? 'Searching…'
      : only === '>' ? `No dot or command matches ${typed}`
      : !mdn.items ? `${only ? 'Not searched' : `No dot or command matches ${typed}`}: MDN does not answer`
      : only ? `No page of MDN matches ${typed}` : `No dot, command or page of MDN matches ${typed}`
    if (empty.textContent !== none) empty.textContent = none
    active = 0
    activate(Math.max(0, items.findIndex((item) => keyOf(item) === key)))
  }

  /** The recent commands, this dot, and the others. They look like the results of the search. */
  const showTiles = () => {
    const { session, currentDot, recentDots, deleteDot, dotUrl, FIELDS } = app
    const tile = (pic: Element, title: string, run: () => unknown, url: () => string | undefined, ...rest: HTMLElement[]) => {
      const button = element('button', { type: 'button', className: 'tile' }, pic, element('span', { className: 'text' }, highlight(title, [])), ...rest)
      button.addEventListener('click', (e) => {
        const to = (e.ctrlKey || e.metaKey) && url()
        if (to) return open(to, '_blank', 'noopener')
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
    /** Without a question before it. Until the dots are closed, its row can bring it back. */
    const removable = (id: string, title: string, button: HTMLElement) => {
      const row = element('li', {}, button, actions(remover(title, () => {
        const restore = deleteDot(id)
        if (!restore) return
        const undo = element('button', { type: 'button', className: 'restore', ariaLabel: `Undo deleting ${title}` }, 'Undo')
        const gone = element('li', { className: 'deleted' }, element('span', {}, `Deleted ${title}`), undo)
        undo.addEventListener('click', () => {
          if (!restore()) return void (gone.firstChild!.textContent = `No room to bring back ${title}`)
          gone.replaceWith(row)
          button.focus()
        })
        row.replaceWith(gone)
        undo.focus()
      })))
      return row
    }
    const rows: HTMLElement[] = []
    const dots = recentDots()
    const here = dots.find(({ id }) => id === currentDot())
    if (here || FIELDS.some((f) => session.dot[f].trim())) {
      const current = tile(picture(() => codeOf(app, session.dot)), session.dot.title || 'Untitled', () => {}, () => undefined, element('span', { className: 'hint' }, 'Open now'))
      current.ariaCurrent = 'page'
      const copy = element('button', { type: 'button', title: 'Continue in a copy' }, 'Fork')
      copy.addEventListener('click', () => {
        close()
        void fork(app)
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
      const when = element('time', { className: 'hint', dateTime: new Date(time).toISOString() }, timeAgo(time))
      rows.push(removable(id, title || 'Untitled', tile(picture(() => unpack(app, id)), title || 'Untitled', () => session.open(id), () => dotUrl(id), when)))
    }
    recent.rows.replaceChildren(...rows)
    none.hidden = !!dots.length
    browse.querySelector('select')!.value = currentTheme()
    where.textContent = app.isSignedIn() ? 'Public, in your account' : 'Kept only in this browser'
    browse.querySelector('.login')!.textContent = app.isSignedIn() ? nameOf(app) : LOGIN
    browse.querySelector('.sync')!.textContent = app.syncing
    keys.textContent = app.MAC ? '⌘ K' : 'Ctrl K'
    hint.textContent = `${app.MAC ? 'Command' : 'Control'} Enter opens a dot in a new tab`
  }

  addEventListener('sync', () => (browse.querySelector('.sync')!.textContent = app?.syncing ?? ''))
  addEventListener('synced', () => {
    if (!dialog.open) return
    // Not under the finger of someone who is about to delete one, or to bring it back.
    if (!recent.rows.contains(document.activeElement) && !recent.rows.querySelector('.deleted')) showTiles()
  })
  input.addEventListener('input', () => {
    askMdn()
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
  })
  // A click in the list keeps the focus in the field.
  list.addEventListener('mousedown', (e) => e.preventDefault())
  list.addEventListener('click', (e) => choose(options.indexOf((e.target as Element).closest<HTMLElement>('[role=option]')!), e.ctrlKey || e.metaKey))
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step && options.length) activate((active + step + options.length) % options.length)
    else if (e.key === 'Enter' && !items.length && isAsking()) eager = true
    else if (e.key === 'Enter') choose(active, e.ctrlKey || e.metaKey)
    else return
    e.preventDefault()
  })

  return (current: App, query: string, byKey: boolean) => {
    if (dialog.open) return close()
    endReplay()
    app = current
    word = atCaret()
    // Another word at the caret is another question.
    const kept = byKey && !query && left.word === word?.slug && Date.now() - left.time < KEEP_MS
    input.value = kept ? left.query : query
    showTiles()
    // Gives the focus back to its button, which can take it back from here.
    more?.close()
    dialog.showModal()
    askMdn()
    search(kept ? left.key : '')
    // On a touch screen the search would open the keyboard, over the pictures.
    ;(byKey || matchMedia('(pointer: fine)').matches ? input : dialog).focus()
    // So that typing starts a new search.
    if (kept) input.select()
  }
}

const nameOf = (app: App) => `@${app.savedAccount()!.handle}`

/** Below the pictures, for what is seldom needed. The theme is only here and in the search. */
function createEnd(app: () => App, close: () => void) {
  const file = element('button', { type: 'button', title: 'Or drop a file on the page' }, 'Open a file')
  file.addEventListener('click', () => {
    // The bar says it if the file cannot be used.
    close()
    pickFile(app().session)
  })
  const login = element('button', { type: 'button', className: 'login' })
  login.addEventListener('click', () => {
    close()
    app().account()
  })
  return element('div', { className: 'end' }, file, createThemeSelect(app), element('a', { href: GITHUB }, 'GitHub'), element('span', { className: 'version' }, `v${version.replace(/\.0$/, '')}`), login, element('span', { className: 'sync', role: 'status' }))
}

function createThemeSelect(app: () => App) {
  const select = element('select', {}, ...Object.entries(THEMES).map(([value, { option }]) => element('option', { value }, option)))
  select.addEventListener('change', () => switchTheme(app(), select.value as Theme))
  return element('label', {}, 'Theme', select)
}

let toggle: ReturnType<typeof createDots> | undefined
/** Opens the dots, or closes them if they are open. */
export const toggleDots = (app: App, query: string, byKey: boolean) => (toggle ??= createDots())(app, query, byKey)

let more: HTMLDialogElement | undefined
let dressed = false
/** Styles for the dots and what follows on copying, whichever is needed first. */
function dress() {
  if (!dressed) style(css)
  dressed = true
}

/** The short link, or one with the steps. Nothing, if the address is the best there is. */
export const betterLink = async (app: App) =>
  (app.isSignedIn() && (await app.loadAccount().then((m) => m.linkTo(app)).catch(() => undefined))) || replayLink(app)

/** After copying: says so, and offers other ways to share. */
export function offerMore(app: App, done: string) {
  const { session, tell, previewLink } = app
  const link = done.startsWith('Link') ? app.copiedLink() : ''
  // One of them was to copy something else. The focus stays where it is.
  if (!link && more?.open) {
    more.ariaLabel = more.querySelector('h2')!.textContent = done
    more.querySelectorAll('.replays, .notes, .qr').forEach((el) => el.remove())
    return
  }
  dress()
  // Closed first, so that the focus is back where the next one is to return it to.
  more?.close()
  more?.remove()
  const heading = element('h2', {}, done)
  const row = (path: string, title: string, run: () => unknown) => {
    const button = element('button', { type: 'button' }, icon(path), title)
    button.addEventListener('click', run)
    return button
  }
  const dialog = more = element('dialog', { className: 'more', ariaLabel: done })
  closeOutside(dialog)
  const close = () => dialog.close()
  // First, so that it gets the focus: a second Enter does no harm there, unlike on the switch.
  const exit = element('button', { type: 'button', className: 'close', ariaLabel: 'Close', title: 'Close' }, icon(ICONS.close))
  exit.addEventListener('click', close)
  // noopener: its own process, so a slow dot there does not slow down typing here.
  const result = element('a', { href: previewLink(), target: '_blank', rel: 'noopener', title: 'Follows your edits while this editor is open' }, icon(ICONS.out), 'Open result in a new tab')
  result.addEventListener('click', close)
  const ways = element('div', {},
    ...('share' in navigator ? [row(ICONS.send, 'Send with another app', async () => {
      close()
      await navigator.share({ title: session.dot.title, url: link || location.href }).catch(() => {}) // Canceled.
    })] : []),
    result,
    row(ICONS.save, 'Save as HTML', () => {
      close()
      const saved = saveHtml(session)
      if (saved) tell(saved)
    }),
    row(ICONS.copy, 'Copy as Markdown', () => markdown(app)),
    ...(app.isSignedIn() ? [] : [row(ICONS.account, 'Log in, for short links', () => {
      close()
      app.account()
    })]),
  )
  const notes = element('div', { className: 'notes' })
  dialog.append(element('div', {}, heading, exit, notes), ways)
  /** What there is to say about this link, and its code. */
  const describe = (link: string) => {
    const qr = qrCode(link)
    const isLonger = !qr && qrCode(link.split('&steps=')[0])
    notes.replaceChildren(...[
      `Whoever opens it sees the result first${link.includes('#at=') ? ', always as you have it now' : ''}. What they change is their own copy.`,
      app.linkedSteps() && !hasReplay(app) && 'They can also replay it.',
      !qr && `This link is too long for a QR code${isLonger ? ' with the replay' : ''}.${isLonger || app.isSignedIn() ? '' : ' Log in for a short one, which fits.'}`,
    ].filter((note) => !!note).map((note) => element('p', {}, note as string)))
    dialog.querySelector('.qr')?.remove()
    if (qr) ways.before(qr)
  }
  if (link) describe(link)
  if (link && hasReplay(app)) notes.after(createSwitch(app, (done, link) => {
    dialog.ariaLabel = heading.textContent = done
    if (link) describe(link)
  }))
  const button = document.querySelector<HTMLElement>('.copy')!
  // Not `close`: that comes after the focus is back on the button, which would be read out with the old name.
  dialog.addEventListener('beforetoggle', (e) => (button.ariaLabel = (e as ToggleEvent).newState === 'open' ? 'Copied' : 'Copy link'))
  // Not beside the button: with the result alone, the bar is not shown, and nothing in it.
  document.querySelector('main')!.before(dialog)
  dialog.showModal()
}

/** Whether the replay goes along. Copies the link again, at once: Safari only allows that on the click. */
function createSwitch(app: App, onCopy: (done: string, link: string) => void) {
  const box = element('input', { id: 'share-replay', type: 'checkbox', role: 'switch', checked: isShared(app.currentDot()) })
  box.setAttribute('aria-describedby', 'share-replay-note')
  box.addEventListener('change', async () => {
    const on = box.checked
    if (!setSharing(app, on)) return void (box.checked = !on)
    let link = ''
    const done = await app.copyLink(app.session, async () => (link = (await betterLink(app)) || location.href))
    // Not if it was changed again meanwhile.
    if (box.checked !== on) return
    // Else the old one would be taken for this.
    onCopy(done ?? 'Link not copied', done ? link : '')
    if (done) app.tell(done)
  })
  return element('div', { className: 'replays' }, element('label', { htmlFor: box.id }, 'Share replay'), box, element('p', { id: 'share-replay-note' }, meaning(app)))
}

async function markdown(app: App) {
  const done = await copyMarkdown(app.session)
  if (!done) return
  app.tell(done)
  offerMore(app, done)
}
