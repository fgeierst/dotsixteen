// The recent dots hold people's work, and delete some of it when storage is full. So after
// every step they must match a simple model: a list, newest first, that loses only its end,
// and only when it must. And storage holds exactly what the list says: no ghosts, no orphans.
import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import * as fc from 'fast-check'
import { bundle, check } from './fuzz.mjs'

/** Everything is scaled down by about 1,000. Browsers give 5 MB to a site ... */
const QUOTA = 5000
/** ... a link holds at most 1 MB, and undo steps are capped too. So one dot always fits by itself. */
const MAX_LINK = 1000
const MAX_UNDO = 1200
/** ... and those of all dots together. */
const UNDO_SPACE = 2000
const LIMIT = 50

let load
before(async () => {
  const { js } = await bundle('Dots', `export * from '/apps/dotsixteen/src/core/dots.ts'`, [{
    name: 'scaled down',
    enforce: 'pre',
    transform: (code, id) => (id.endsWith('dots.ts') ? code.replace('UNDO_SPACE = 2_000_000', `UNDO_SPACE = ${UNDO_SPACE}`) : null),
  }])
  assert.ok(!/2_000_000|2e6|2000000/.test(js), 'the space for undo steps must be scaled down')
  // Node has no window to tell that something has changed.
  load = new Function('localStorage', 'history', 'location', `const dispatchEvent = () => {};${js};return Dots`)
})

function createStorage() {
  const items = new Map()
  const used = () => [...items].reduce((sum, [k, v]) => sum + k.length + v.length, 0)
  const storage = {
    items,
    used,
    blocked: false,
    getItem: (key) => items.get(key) ?? null,
    removeItem: (key) => void items.delete(key),
    setItem(key, value) {
      const had = items.has(key) ? key.length + items.get(key).length : 0
      if (storage.blocked || used() - had + key.length + value.length > QUOTA) throw new DOMException('Full', 'QuotaExceededError')
      items.set(key, value)
    },
  }
  return storage
}

const upTo = (max) => fc.oneof({ weight: 2, arbitrary: fc.nat(60) }, { weight: 1, arbitrary: fc.nat(max) })
const which = fc.nat(70)
const title = fc.constantFrom('', 'My dot', 'Grüße 👋', '"\\\n', 'e\u0301\u200d')
const action = fc.oneof(
  { weight: 5, arbitrary: fc.record({ do: fc.constant('save'), which, size: upTo(MAX_LINK), title }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('new dots'), count: fc.nat(60) }) },
  { weight: 3, arbitrary: fc.record({ do: fc.constant('undo steps'), which, size: upTo(MAX_UNDO) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('open link'), which }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant('delete'), which, back: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('other data'), size: fc.nat(500) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('block'), blocked: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('reload') }) },
)
/** Dots from an earlier visit. */
const earlier = fc.array(fc.record({ size: fc.nat(200), undo: fc.boolean() }), { maxLength: 5 })

test('fuzz: recent dots match a simple list', async (t) => {
  let full = 0
  let refused = 0
  let emptied = 0
  await check(t, 500, fc.property(earlier, fc.array(action, { maxLength: 40, size: 'medium' }), (earlier, actions) => {
    const storage = createStorage()
    const history = { state: null, replaceState: (state) => (history.state = state) }
    let ids = 0
    let links = 0
    /** Unique, so that a mix-up shows. */
    const linkOf = (size) => `1${++links}`.padEnd(size, '_')
    /** Newest first: { id, title, link, undo } */
    let model = earlier.map(({ size, undo }) => ({ id: `id${++ids}`, title: 'Earlier', link: linkOf(size), undo: undo ? '[1]' : null }))
    if (earlier.length) storage.items.set('dots', JSON.stringify(model.map(({ id, title, link }, i) => ({ id, title, time: 1000 - i, size: link.length }))))
    for (const { id, link, undo } of model) {
      storage.items.set(`dot:${id}`, link)
      if (undo) storage.items.set(`undo:${id}`, undo)
    }
    let dots = load(storage, history, { pathname: '/' })

    const matches = (step) => {
      const entries = dots.recentDots()
      assert.deepEqual(entries.map(({ id, title, size }) => ({ id, title, size })), model.map(({ id, title, link }) => ({ id, title, size: link.length })), `the list, after ${step}`)
      for (const { id, link, undo } of model) {
        assert.equal(dots.dotUrl(id), `/#dot=${link}`, `the code of ${id}, after ${step}`)
        assert.equal(dots.loadUndo(id), undo, `the undo steps of ${id}, after ${step}`)
      }
      const expected = model.flatMap(({ id, undo }) => (undo === null ? [`dot:${id}`] : [`dot:${id}`, `undo:${id}`]))
      assert.deepEqual([...storage.items.keys()].filter((k) => /^(dot|undo):/.test(k)).sort(), expected.sort(), `nothing else is stored, after ${step}`)
    }

    /** Takes over which steps are gone: the oldest, and as few as possible. */
    const dropped = (order, needed) => {
      const had = order.filter((d) => d.undo !== null)
      const gone = had.filter((d) => dots.loadUndo(d.id) === null)
      assert.deepEqual(gone, had.slice(had.length - gone.length), 'the oldest steps go first')
      if (gone.length) assert.ok(needed(`undo:${gone[0].id}${gone[0].undo}`.length), `the steps of ${gone[0].id} were given up without need`)
      for (const d of gone) d.undo = null
      return gone.length
    }

    const save = (id, title, link) => {
      const before = model
      const old = before.find((d) => d.id === id)
      dots.rememberDot(id, title, link)
      const wanted = [{ id, title, link, undo: old?.undo ?? null }, ...before.filter((d) => d.id !== id)]
      const cost = ({ id, title, link, undo }) =>
        `dot:${id}${link}`.length + (undo === null ? 0 : `undo:${id}${undo}`.length) + JSON.stringify({ id, title, time: Date.now(), size: link.length }).length + 1
      if (storage.blocked) return void refused++ // Nothing may change: the link still holds the dot.
      const kept = dots.recentDots().length
      model = wanted.slice(0, kept)
      assert.ok(kept > 0, 'the dot itself is kept')
      const lost = kept < wanted.length && kept < LIMIT
      // An entry of the list may come on top, and the dot that is one too many: it only goes after the new one is stored.
      const extra = 100 + (wanted[LIMIT] ? cost(wanted[LIMIT]) : 0)
      if (dropped(model, (size) => lost || storage.used() + size + extra > QUOTA)) emptied++
      if (lost) assert.ok(model.every((d) => d.undo === null), 'no dot goes while there are steps to give up')
      if (kept < Math.min(LIMIT, wanted.length)) {
        full++
        // While making room, the old list is still there. That costs up to one entry for each dot given up.
        const slack = 100 * (wanted.length - kept)
        assert.ok(storage.used() + cost(wanted[kept]) + slack > QUOTA, `${wanted[kept].id} was given up without need`)
      }
    }

    matches('loading')
    for (const a of actions) {
      const at = model[a.which % (model.length + 1)]
      if (a.do === 'save') save(at?.id ?? `id${++ids}`, a.title, linkOf(a.size))
      else if (a.do === 'new dots') for (let i = 0; i < a.count; i++) save(`id${++ids}`, '', linkOf(9))
      else if (a.do === 'undo steps') {
        const undo = 'u'.repeat(a.size)
        const before = at && dots.loadUndo(at.id)
        dots.saveUndo(at?.id ?? 'unknown', undo)
        // When full, the old ones stay. They no longer fit the text, which loading them notices.
        if (at) {
          at.undo = dots.loadUndo(at.id) === undo && !storage.blocked ? undo : before
          const others = model.filter((d) => d !== at)
          const all = () => model.reduce((sum, d) => sum + (d.undo?.length ?? 0), 0)
          const [had, kept] = [all(), at.undo?.length ?? 0]
          if (dropped(others, (size) => storage.used() + size + (at.undo === undo ? 0 : a.size) > QUOTA || kept + others.reduce((sum, d) => sum + (dots.loadUndo(d.id)?.length ?? 0), 0) + size > UNDO_SPACE)) emptied++
          if (at.undo === undo && undo !== before) assert.ok(all() <= UNDO_SPACE, `steps take ${all()} of ${had}`)
        }
      } else if (a.do === 'delete') {
        const restore = dots.deleteDot(at?.id ?? 'unknown')
        assert.equal(!!restore, !!at && !storage.blocked)
        if (restore && !a.back) model = model.filter((d) => d !== at)
        else if (restore) assert.ok(restore(), 'there is room for what was there')
      } else if (a.do === 'open link') {
        history.state = null
        const id = dots.dotId(at?.link ?? 'unknown')
        assert.equal(id === at?.id, !!at, 'a link finds its dot again')
        assert.equal(history.state.id, id)
      } else if (a.do === 'other data') try { storage.setItem('other', 'x'.repeat(a.size)) } catch {}
      else if (a.do === 'block') storage.blocked = a.blocked
      else if (a.do === 'reload') dots = load(storage, history, { pathname: '/' })
      matches(JSON.stringify(a))
    }
  }))
  t.diagnostic(`storage ran full in ${full} saves, refused ${refused}, and gave up steps ${emptied} times`)
})
