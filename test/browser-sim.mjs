// A browser with tabs, reduced to what saving and the preview tabs need: timers, a worker,
// storage, broadcast channels, history and navigation. It has no time and no order of its own.
// Everything that would happen later waits in a lane, and the test decides which lane goes next.
// Within a lane the order is kept, where a browser keeps it: timers of one page, or the
// messages from one tab. Worker replies each have their own, so they can overtake each other.
import vm from 'node:vm'

const ORIGIN = 'http://sim'

/** Runs what is already due: promises that have been resolved. */
const settle = () => new Promise(setImmediate)

export function createBrowser({ script, boot, jobs }) {
  const lanes = new Map()
  const storage = new Map()
  const channels = new Set()
  const tabs = []
  let now = 1e12
  let ids = 0

  const post = (lane, run, due = 0) => {
    const queue = lanes.get(lane) ?? []
    lanes.set(lane, queue)
    const task = { id: ++ids, run, due }
    const after = queue.findIndex((t) => t.due > due)
    queue.splice(after < 0 ? queue.length : after, 0, task)
    return task.id
  }
  const drop = (lane, id) => {
    const rest = (lanes.get(lane) ?? []).filter((t) => t.id !== id)
    if (rest.length) lanes.set(lane, rest)
    else lanes.delete(lane)
  }

  function open(url) {
    const tab = { id: ++ids, entries: [{ url: new URL(url, ORIGIN).href, state: null, page: ++ids }], at: 0, page: null, leaving: false }
    tabs.push(tab)
    load(tab)
    return tab
  }

  function unload(tab) {
    const { page } = tab
    if (!page) return
    page.fire('pagehide')
    page.alive = false
    for (const lane of [...lanes.keys()]) if (lane.startsWith(`${page.id}:`)) lanes.delete(lane)
    for (const c of [...channels]) if (c.page === page) channels.delete(c)
  }
  /** Leaves the page a moment later, as browsers do. A newer navigation replaces an older one. */
  function navigate(tab, change, possible = () => true) {
    tab.leaving = true
    lanes.delete(`${tab.page.id}:navigation`)
    post(`${tab.page.id}:navigation`, () => {
      if (!possible()) return void (tab.leaving = false)
      unload(tab)
      change()
      load(tab)
    })
  }

  function load(tab) {
    tab.leaving = false
    const listeners = {}
    const page = (tab.page = {
      id: `page${++ids}`, tab, alive: true, worker: null,
      fire: (type, event = {}) => (listeners[type] ?? []).forEach((f) => f(event)),
      later: (lane, run) => post(`${page.id}:${lane}`, run),
    })
    const entry = () => tab.entries[tab.at]
    const url = () => new URL(entry().url)
    const timers = `${page.id}:timers`
    const setTimeout = (run, ms = 0) => post(timers, run, now + ms)

    const location = {
      get href() { return entry().url },
      set href(to) {
        const next = { url: new URL(to, entry().url).href, state: null, page: ++ids }
        navigate(tab, () => tab.entries.splice(++tab.at, Infinity, next))
      },
      get hash() { return url().hash },
      get search() { return url().search },
      get pathname() { return url().pathname },
      reload: () => navigate(tab, () => {}),
    }
    const change = (state, to) => ({ url: new URL(to ?? '', to === undefined ? entry().url : ORIGIN).href, state: structuredClone(state), page: entry().page })
    const withHash = (state, to) => (to === undefined ? { ...change(state, ''), url: entry().url } : change(state, to))
    const history = {
      get state() { return entry().state },
      pushState(state, _, to) {
        tab.entries.splice(tab.at + 1, Infinity, withHash(state, to))
        tab.at++
        page.onPush?.(state)
      },
      replaceState: (state, _, to) => void (tab.entries[tab.at] = withHash(state, to)),
    }

    const scope = {
      location, history, setTimeout, URL, URLSearchParams, structuredClone, console,
      clearTimeout: (id) => drop(timers, id),
      requestAnimationFrame: (run) => setTimeout(run, 16),
      cancelAnimationFrame: (id) => drop(timers, id),
      performance: { now: () => now - 1e12, mark() {} },
      crypto: { randomUUID: () => `id${++ids}` },
      navigator: { clipboard: { write: async ([item]) => void (page.clipboard = await item['text/plain']) } },
      ClipboardItem: class { constructor(types) { Object.assign(this, types) } },
      document: { hidden: false, title: '', ariaNotify() {}, activeElement: null },
      addEventListener: (type, f) => (listeners[type] ??= []).push(f),
      Event: class {},
      dispatchEvent() {},
      localStorage: {
        getItem: (key) => storage.get(key) ?? null,
        removeItem: (key) => void storage.delete(key),
        setItem: (key, value) => { storage.set(key, String(value)); browser.onStore?.(key, String(value), page) },
      },
      BroadcastChannel: class {
        constructor(name) { Object.assign(this, { name, page, id: ++ids }); channels.add(this) }
        close() { channels.delete(this) }
        postMessage(data) {
          for (const c of channels) if (c !== this && c.name === this.name) {
            const copy = structuredClone(data)
            post(`${c.page.id}:channel ${c.id} from ${tab.id}`, () => channels.has(c) && c.onmessage?.({ data: copy }))
          }
        }
      },
      Worker: class {
        constructor() { page.worker = this; this.failNext = false }
        postMessage({ id, job, input }) {
          const copy = structuredClone(input)
          page.later(`worker job ${id}`, () => {
            if (page.worker !== this) return
            const error = this.failNext && 'Error: out of memory'
            this.failNext = false
            this.onmessage({ data: error ? { id, error } : { id, result: jobs[job](copy) } })
          })
        }
      },
      // Compressing on the page itself takes time as well.
      encodeHere: (dot) => new Promise((done) => page.later('encode', () => done(jobs.encodeDot(dot)))),
    }
    scope.window = scope
    page.scope = scope
    const context = vm.createContext(scope)
    scope.clock = () => ++now // No two saves in the same millisecond.
    vm.runInContext('Date.now = clock', context)
    script.runInContext(context)
    boot(page)
  }

  const browser = {
    tabs, storage, open, settle,
    /** Lets one waiting thing happen. False if nothing waits. */
    async step(which) {
      if (!lanes.size) return false
      const lane = [...lanes.keys()][which % lanes.size]
      const queue = lanes.get(lane)
      const task = queue.shift()
      if (!queue.length) lanes.delete(lane)
      now = Math.max(now, task.due)
      task.run()
      await settle()
      return true
    },
    close(tab) {
      unload(tab)
      tabs.splice(tabs.indexOf(tab), 1)
    },
    /** Back (-1) or Forward (1). To an entry of the same page this only changes the address, and tells the page. */
    go(tab, by) {
      const [from, to] = [tab.entries[tab.at], tab.entries[tab.at + by]]
      if (!to) return false
      if (from.page !== to.page) navigate(tab, () => (tab.at = tab.entries.indexOf(to)), () => tab.entries.includes(to)) // Gone, if the page adds an entry first.
      else {
        tab.at += by
        const { page } = tab
        if (from.url !== to.url) page.later('events', () => page.fire('hashchange'))
      }
      return true
    },
  }
  return browser
}
