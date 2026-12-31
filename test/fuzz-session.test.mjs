// Edits, slow saves, forks, Back, reloads and preview tabs, in any order: runs the real session,
// store, recent dots and preview tabs in a simulated browser (browser-sim.mjs).
//   Saving:   when all is quiet, the link and the recent dots hold exactly what was typed.
//             What is stored for a dot never goes back to an older version of it.
//             "Saved" is only said, and a link only copied, when it holds the last edit.
//   Leaving:  Fork, New dot, a recent dot and Back never drop an edit.
//   Replay:   changes nothing that is saved, and ends up where it should, wherever it is cut off.
//   Previews: when all is quiet, the result and every preview tab show the dot as it is now,
//             and its scripts have run with it.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import vm from 'node:vm'
import * as fc from 'fast-check'
import { guardLoops } from '../packages/dot/src/loops.ts'
import { createBrowser } from './browser-sim.mjs'
import { bundle, check, mostlyChecked } from './fuzz.mjs'

/** Too large for a link. */
const HUGE = '<!--huge-->'
const encodeDot = ({ title, html, css, js, md }) => {
  const link = '1' + Buffer.from(JSON.stringify([title, html, css, js, md])).toString('base64url')
  return html.includes(HUGE) ? link.padEnd(1_000_001, '_') : link
}
const decode = (link) => JSON.parse(Buffer.from(link.slice(1), 'base64url'))
const list = ({ title, html, css, js, md }) => [title, html, css, js, md]
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

let script
before(async () => {
  const { js } = await bundle('App', `
    export { createSession, copyLink } from '/apps/dotsixteen/src/core/session.ts'
    export { currentDot, loadDot, previewLink } from '/apps/dotsixteen/src/core/store.ts'
    export { recentDots } from '/apps/dotsixteen/src/core/dots.ts'
    export { createAppHistory } from '/packages/dot/src/editor/app-history.ts'
    export { openChannel, VIEW } from '/apps/dotsixteen/src/core/mirror.ts'
    export { follow } from '/apps/dotsixteen/src/core/follow.ts'`, [{
    name: 'simulated',
    enforce: 'pre',
    resolveId: (id) => (/^(\.|@dotsixteen\/dot)\/(codec|preview)$/.test(id) ? `\0sim-${id.split("/").at(-1)}` : null),
    load: (id) => ({
      '\0sim-codec': 'export const encodeDot = (dot) => encodeHere(dot); export const decodeDot = async (text) => decodeLink(text)',
      '\0sim-preview': 'export const createPreview = (...args) => previewIn(...args)',
    })[id] ?? null,
    transform: (code, id) => (id.endsWith('background.ts') ? code.replace(`new URL('./worker.ts', import.meta.url)`, `'worker'`) : null),
  }])
  assert.ok(!js.includes('import.meta'), 'the worker must be the simulated one')
  script = new vm.Script(`${js};globalThis.App = App`)
})

/** Stands in for preview.ts: remembers what the result shows, and with what its scripts ran. */
const createPreview = (page) => (_host, onStale) => {
  const preview = (page.preview = { live: null, next: null })
  return {
    prepare() {},
    runTime: () => 20,
    render(dot) {
      const next = (preview.next = { ...dot, ran: dot, gone: false, broken: false })
      page.later('frames', () => {
        if (preview.next !== next) return
        preview.live = next
        preview.next = null
      })
    },
    update(css, html) {
      const { live } = preview
      if (!live || live.gone) return false
      live.css = css
      if (html !== undefined && html !== live.html) {
        if (live.broken) page.later('frames', () => preview.live === live && onStale())
        else live.html = html
      }
      return !preview.next
    },
  }
}

const newStats = () => ({ links: 0, replays: 0, saved: 0, left: 0, forks: 0, copied: 0, results: 0, previews: 0, shared: 0, unloaded: 0, copiedElsewhere: 0 })

async function simulate(actions, stats) {
  const problems = []
  const problem = (text) => problems.push(text)
  /** Every dot by id: all its versions as typed, and up to which one is stored. */
  const dots = new Map()
  let version = 0

  const boot = async (page) => {
    const { scope } = page
    scope.decodeLink = (text) => { const [title, html, css, js, md] = decode(text); return { title, html, css, js, md } }
    scope.previewIn = createPreview(page)
    const { App } = scope
    const host = { innerHTML: '', firstElementChild: {} }
    const view = new URLSearchParams(scope.location.hash.slice(1)).get(App.VIEW)
    if (view) {
      page.kind = 'preview'
      App.follow(host, view, { openChannel: App.openChannel, createPreview: scope.previewIn, param: App.VIEW })
      return
    }
    const dot = (await App.loadDot()) ?? { title: 'New', html: '', css: '', js: '', md: '' }
    page.kind = 'editor'
    page.typed = { ...dot }
    page.dot = App.currentDot()
    const known = dots.get(page.dot)
    if (!known) dots.set(page.dot, { versions: [list(dot)], stored: -1, shared: false })
    else {
      // KNOWN LIMIT: with one dot open in two editors, the last one to save wins.
      if (openElsewhere(page.dot, page)) known.shared = true
      const at = known.versions.findLastIndex((v) => same(v, list(dot)))
      // An unsaved empty dot reopens as a fresh dot (title: 'New') on Back.
      if (!stored(page.dot) && !['html', 'css', 'js', 'md'].some((f) => dot[f].trim())) {
        known.versions.push(list(dot))
        known.edited = false
      } else if (at < 0) problem(`${page.dot} came back with text that was never typed`)
      // Also when an older entry of the browser's history is opened again.
      else if (!known.shared && stored(page.dot) && !same(stored(page.dot), list(dot))) problem(`${page.dot} came back as ${JSON.stringify(list(dot))}, but was stored as ${JSON.stringify(stored(page.dot))}`)
      else if (at < known.promised && !known.shared) problem(`${page.dot} came back older than it was when it was "Saved"`)
      else {
        known.versions.push(list(dot))
        // See the known limit in checkLeft: its edits were never saved.
        if (!stored(page.dot)) known.edited = false
      }
    }
    page.onPush = (state) => {
      if (!page.forking) {
        if (openElsewhere(state.id, page)) dots.get(state.id).shared = true
        return
      }
      // Fork: from here on this page is another dot. The original must be safe.
      const original = dots.get(page.dot)
      const latest = original.versions.at(-1)
      const nonEmpty = latest.slice(1).some((s) => s.trim())
      if (!original.shared && original.edited && nonEmpty && !same(stored(page.dot), latest)) problem(`forking ${page.dot} dropped its last edit`)
      page.dot = state.id
      const title = page.typed.title
      const numbers = title.match(/\d+/g)
      const last = numbers?.at(-1)
      const at = title.lastIndexOf(last)
      page.typed.title = last ? title.slice(0, at) + `${Number(last) + 1}`.padStart(last.length, '0') + title.slice(at + last.length) : `${title || 'Untitled'} 2`
      dots.set(page.dot, { versions: [list(page.typed)], stored: -1, shared: false, edited: true })
      stats.forks++
    }
    page.contentEdits = 0
    page.session = App.createSession(dot, false, host, App.createAppHistory(), ({ text, problem, saved: isSaved }) => {
      if (problem) page.told = text
      if (!isSaved || !page.unsaid) return
      page.unsaid = false
      // After Back the address is another dot's, until this page is replaced. Then the recent dots have it.
      const saved = page.wentBack ? browser.storage.get(`dot:${page.dot}`) : linkOf(page)
      if (!saved || !same(decode(saved), list(page.typed))) problem(`said "Saved" before the last edit of ${page.dot} was in the link`)
      else dots.get(page.dot).promised = dots.get(page.dot).versions.length - 1
      stats.saved++
    })
    page.ready = true
  }

  const browser = createBrowser({ script, boot, jobs: { encodeDot } })
  const stored = (id) => (browser.storage.has(`dot:${id}`) ? decode(browser.storage.get(`dot:${id}`)) : null)
  const linkOf = (page) => /#dot=(.*)/.exec(page.scope.location.href)?.[1]
  const pages = (kind) => browser.tabs.map((t) => t.page).filter((p) => p.kind === kind && p.ready !== false)
  /** Also when the other tab is only on its way there. */
  const openElsewhere = (id, page) => browser.tabs.some((t) => t.page !== page && (t.page.dot === id || t.entries[t.at].state?.id === id))
  const markShared = () => {
    const open = pages('editor').map((p) => p.dot)
    open.forEach((id, i) => { if (open.indexOf(id) !== i) dots.get(id).shared = true })
  }

  browser.onStore = (key, value) => {
    const id = /^dot:(.*)/.exec(key)?.[1]
    if (!id) return
    const dot = dots.get(id)
    if (!dot || dot.shared) return
    const at = dot.versions.findIndex((v, i) => i >= dot.stored && same(v, decode(value)))
    if (at < 0) problem(`${id} was overwritten with ${dot.versions.some((v) => same(v, decode(value))) ? 'an older version' : 'text that is not its own'}: ${JSON.stringify(decode(value))}`)
    else dot.stored = at
  }
  /** Leaving on purpose must have saved the last edit. */
  const checkLeft = (page) => {
    const dot = dots.get(page.dot)
    // KNOWN LIMIT: Back to another page unloads this one at once, and with it edits that are not
    // saved yet (300 ms). Whatever was said to be saved is still checked, when the dot is opened.
    if (page.unloads) return void stats.unloaded++
    if (dot.shared || page.typed.html.includes(HUGE) || !dot.edited) return
    if (!['html', 'css', 'js', 'md'].some((f) => page.typed[f].trim())) return
    if (!same(stored(page.dot), list(page.typed))) problem(`leaving ${page.dot} dropped its last edit: ${JSON.stringify(list(page.typed))}, stored ${JSON.stringify(stored(page.dot))}`)
    stats.left++
  }

  browser.open('/')
  await browser.settle()

  const act = async (a) => {
    const all = pages('editor').filter((p) => p.ready && !p.tab.leaving)
    const page = all[a.tab % all.length]
    if (a.do === 'wait') {
      for (const which of a.steps) {
        const before = new Map(browser.tabs.map((t) => [t, t.page]))
        await browser.step(which)
        for (const [tab, old] of before) if (tab.page !== old && old.kind === 'editor') checkLeft(old)
        markShared()
      }
    } else if (a.do === 'new tab') {
      if (browser.tabs.length < 4) browser.open('/')
    } else if (a.do === 'follow a link in the result' || a.do === 'script takes the result apart') {
      const shown = browser.tabs.map((t) => t.page).filter((p) => p.preview?.live)
      const one = shown[a.tab % shown.length]
      if (!one) return
      if (a.do === 'script takes the result apart') one.preview.live.broken = true
      else {
        one.preview.live.gone = true
        const of = one.kind === 'editor' ? one : pages('editor').find((p) => p.dot === viewed(one))
        one.preview.live.goneAt = of?.contentEdits
      }
    } else if (!page) return
    else if (a.do === 'edit') {
      const value = a.value.replace('#', `v${++version}`)
      if (page.typed[a.field] === value || (page.replay && a.field !== 'title')) return
      page.typed[a.field] = value
      dots.get(page.dot).versions.push(list(page.typed))
      dots.get(page.dot).edited = true
      if (a.field !== 'title' && a.field !== 'md') page.contentEdits++
      page.unsaid = true
      page.session.edit(a.field, value)
    } else if (a.do === 'replay') {
      // Shows other texts for a while, and then goes back, or stays there: then those are edits.
      const { typed, session } = page
      if (!page.replay) {
        session.startReplay()
        page.replay = { ...typed }
        stats.replays++
      }
      for (const [field, value, whole] of a.shows) {
        page.replay[field] = value.replace('#', `v${++version}`)
        session.edit(field, page.replay[field])
        if (whole) session.replayed()
      }
      if (a.end) endReplay(page, a.end === 'stay')
    } else if (a.do === 'preview') {
      if (browser.tabs.length < 4) browser.open(page.scope.App.previewLink())
    } else if (a.do === 'fork') {
      if (page.going) return
      page.going = page.forking = true
      void page.session.fork().then(() => (page.going = page.forking = false))
    } else if (a.do === 'open') {
      // Not one that is open elsewhere: two editors of one dot overwrite each other.
      const open = pages('editor').map((p) => p.dot)
      const free = page.scope.App.recentDots().filter((d) => !open.includes(d.id))
      if (!free.length || page.going) return
      page.going = true
      void page.session.open(free[a.which % free.length].id).then(() => (page.going = false))
    } else if (a.do === 'new dot') {
      if (page.going) return
      page.going = true
      // As palette.ts does it.
      void page.session.saveAll().then((saved) => {
        if (saved) page.scope.location.href = './'
        page.going = false
      })
    } else if (a.do === 'back' || a.do === 'forward') {
      if (!browser.go(page.tab, a.do === 'back' ? -1 : 1)) return
      page.wentBack = true
      page.unloads = page.tab.leaving
    }
    else if (a.do === 'copy link') {
      const { typed, tab } = page
      const from = dots.get(page.dot).versions.length - 1
      const id = page.dot
      const huge = typed.html.includes(HUGE)
      void page.scope.App.copyLink(page.session, async () => {}).then((said) => {
        if (said !== 'Link copied' || huge || page.dot !== id || tab.page !== page || dots.get(id).shared) return
        // KNOWN LIMIT: Back or another dot during the save, and the address that is copied is the other dot's.
        if (page.wentBack || tab.leaving) return void stats.copiedElsewhere++
        const copied = decode(/#dot=(.*)/.exec(page.clipboard)?.[1] ?? '1W10')
        if (!dots.get(id).versions.slice(from).some((v) => same(v, copied))) problem(`copied a link to ${id} without its last edit`)
        stats.copied++
      })
    } else if (a.do === 'hide') {
      for (const hidden of [true, false]) {
        page.scope.document.hidden = hidden
        page.fire('visibilitychange')
      }
    } else if (a.do === 'worker fails') {
      if (!page.worker) return
      if (a.which % 2) page.worker.failNext = true
      else { const { worker } = page; page.worker = null; worker.onerror() }
    }
    await browser.settle()
    markShared()
  }
  const endReplay = (page, stay) => {
    const { replay, typed, session } = page
    page.replay = undefined
    session.endReplay()
    for (const field of ['html', 'css', 'js', 'md']) {
      const value = (stay ? replay : typed)[field]
      if (value !== typed[field]) {
        typed[field] = value
        dots.get(page.dot).versions.push(list(typed))
        dots.get(page.dot).edited = page.unsaid = true
        if (field !== 'md') page.contentEdits++
      }
      session.edit(field, value)
    }
  }
  const viewed = (page) => new URLSearchParams(page.scope.location.hash.slice(1)).get('view')

  const checkShown = (page, editor) => {
    const { live, next } = page.preview ?? {}
    const { typed } = editor
    const who = page === editor ? 'the result' : 'a preview tab'
    if (next) problem(`${who} never finished loading`)
    if (!live) return problem(`${who} shows nothing`)
    if (live.gone && live.goneAt === editor.contentEdits) return // Stays on the other page until the next edit.
    const should = [typed.html, typed.css, guardLoops(typed.js)]
    if (live.gone || !same([live.html, live.css, live.js], should)) return problem(`${who} is not up to date: ${live.gone ? 'on another page' : JSON.stringify([live.html, live.css, live.js])} instead of ${JSON.stringify(should)}`)
    if ((typed.js.trim() || /<(script|template)/i.test(typed.html)) && live.ran.html !== typed.html) problem(`${who} did not run its script again for ${typed.html}`)
    if (page !== editor && page.scope.document.title !== `${typed.title || 'Untitled'} · Preview`) problem(`the title of ${who} is ${page.scope.document.title}`)
    stats[page === editor ? 'results' : 'previews']++
  }
  const quiet = async () => {
    for (const page of pages('editor')) if (page.replay && !page.tab.leaving) endReplay(page, false)
    for (let i = 0; ; i++) {
      if (i > 2000) return problem('never becomes quiet')
      const before = new Map(browser.tabs.map((t) => [t, t.page]))
      if (!(await browser.step(0))) break
      for (const [tab, old] of before) if (tab.page !== old && old.kind === 'editor') checkLeft(old)
      markShared()
    }
    for (const page of pages('editor')) {
      const dot = dots.get(page.dot)
      if (dot.shared) { stats.shared++; continue }
      checkShown(page, page)
      if (page.typed.html.includes(HUGE)) {
        if (!/too large/.test(page.told)) problem(`did not say that ${page.dot} is too large`)
        continue
      }
      if (!dot.edited) continue // Then it has no link of its own, and is not listed.
      // Empty / whitespace-only dots are intentionally not saved locally (d0052).
      if (!['html', 'css', 'js', 'md'].some((f) => page.typed[f].trim())) {
        if (stored(page.dot)) problem(`saved an empty dot ${page.dot} locally`)
        continue
      }
      const link = linkOf(page)
      if (!link || !same(decode(link), list(page.typed))) problem(`the link of ${page.dot} holds ${link && JSON.stringify(decode(link))} instead of ${JSON.stringify(list(page.typed))}`)
      if (!same(stored(page.dot), list(page.typed))) problem(`the recent dots hold ${JSON.stringify(stored(page.dot))} instead of ${JSON.stringify(list(page.typed))}`)
      const entry = page.scope.App.recentDots().find((d) => d.id === page.dot)
      if (entry?.title !== page.typed.title) problem(`${page.dot} is listed as ${entry?.title}, not ${page.typed.title}`)
      if (page.unsaid) problem(`never said that ${page.dot} is saved`)
      stats.links++
    }
    for (const page of pages('preview')) {
      const editor = pages('editor').find((p) => p.dot === viewed(page))
      if (editor && !dots.get(editor.dot).shared) checkShown(page, editor)
    }
  }

  for (const [i, a] of [...actions, { do: 'become quiet' }].entries()) {
    if (a.do === 'become quiet') await quiet()
    else await act(a)
    if (problems.length) throw new Error(`${problems[0]}\n(in action ${i}, ${a.do})`)
  }
}

const VALUES = {
  title: ['', 'Title #', 'Dot', 'Dot 9 (#) x', 'Dot 099'],
  html: ['', '<p>#</p>', '<p>#</p>', '<p>#</p', '<p>#</p><scr', '<script>#</script>', '<template>#</template>', `${HUGE}#`],
  css: ['', 'p { top: #px }', '/* # */'],
  md: ['', '# #', '#'],
  js: ['', ' ', 'log("#")', 'for (const x of []) log("#")', 'for (;0;) "#"', 'while (0) "#"', 'while (0) log("#")', 'alert("#")', 'log("#"', '// #'],
}
const edit = fc.constantFrom('html', 'html', 'js', 'js', 'css', 'md', 'title').chain((field) => fc.record({ do: fc.constant('edit'), tab: fc.nat(3), field: fc.constant(field), value: fc.constantFrom(...VALUES[field]) }))
const act = (weight, name, more = {}) => ({ weight, arbitrary: fc.record({ do: fc.constant(name), tab: fc.nat(3), ...more }) })
const actions = fc.array(fc.oneof(
  { weight: 10, arbitrary: edit },
  { weight: 12, arbitrary: fc.record({ do: fc.constant('wait'), steps: fc.array(fc.nat(11), { minLength: 1, maxLength: 8 }) }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant('become quiet') }) },
  act(4, 'replay', {
    shows: fc.array(fc.constantFrom('html', 'css', 'js', 'md').chain((field) => fc.tuple(fc.constant(field), fc.constantFrom(...VALUES[field]), fc.boolean())), { maxLength: 4 }),
    end: fc.constantFrom('', '', 'stay', 'back'),
  }),
  act(2, 'preview'),
  act(1, 'new tab'),
  act(2, 'fork'),
  act(2, 'open', { which: fc.nat(9) }),
  act(1, 'new dot'),
  act(2, 'back'),
  act(2, 'forward'),
  act(1, 'copy link'),
  act(1, 'hide'),
  act(1, 'worker fails', { which: fc.nat(1) }),
  act(1, 'follow a link in the result'),
  act(1, 'script takes the result apart'),
), { maxLength: 30, size: 'medium' })

test('fuzz: saves and previews converge in any order of events', async (t) => {
  const stats = newStats()
  await check(t, 400, fc.property(actions, (actions) => simulate(actions, stats)))
  t.diagnostic(JSON.stringify(stats))
  mostlyChecked(stats.links + stats.left + stats.copied, stats.shared + stats.unloaded + stats.copiedElsewhere, 0.1)
})

/** What the fuzz test found, as it shrank it. */
const FOUND = {
  'says "Saved" only when the last edit is in the link': [{ do: 'copy link' }, { do: 'edit', field: 'html', value: '<p>#</p>' }],
  'a save that is under way when forking stays with the original': [{ do: 'copy link' }, { do: 'fork' }],
  'a fork right after Back does not take the address of another dot': [{ do: 'fork' }, { do: 'become quiet' }, { do: 'back' }, { do: 'fork' }],
  'nor after going Back twice, to the same address again': [
    { do: 'fork' }, { do: 'wait', steps: [5] }, { do: 'fork' }, { do: 'wait', steps: [5] }, { do: 'open', which: 0 }, { do: 'wait', steps: [5] },
    { do: 'back' }, { do: 'edit', field: 'html', value: '<script>#</script>' }, { do: 'fork' }, { do: 'back' }, { do: 'edit', field: 'html', value: '' },
  ],
  'Back and Forward show a dot as it is now, not as it was then': [{ do: 'fork' }, { do: 'edit', field: 'html', value: '<p>#</p>' }, { do: 'back' }, { do: 'become quiet' }, { do: 'forward' }],
  'an edit while a dot that is too large is being saved is tried as well': [
    { do: 'fork' }, { do: 'edit', field: 'html', value: `${HUGE}#` }, { do: 'wait', steps: [0, 0, 0, 0] }, { do: 'wait', steps: [0] },
    { do: 'back' }, { do: 'wait', steps: [0, 0] }, { do: 'edit', field: 'html', value: '<p>#</p>' },
  ],
}
for (const [name, actions] of Object.entries(FOUND)) test(name, () => simulate(actions.map((a) => ({ tab: 0, ...a })), newStats()))
