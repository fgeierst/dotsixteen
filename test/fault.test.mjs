// Finding an error of the dot in the code, see packages/dot/src/fault.ts.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as fc from 'fast-check'
import { columnOf, find, moved, wording } from '../packages/dot/src/fault.ts'
import { guardLoops } from '../packages/dot/src/loops.ts'

test('finds the column in front of what the loop guard has added', () => {
  for (const code of ['for (const a of b) c.d()', 'while (a) { b(); c() } d()', 'for (;;) for (;;) x(); y()', 'if (a) { b() } c()', 'do a(); while (b); c()']) {
    const runs = guardLoops(code)
    for (const word of code.matchAll(/\w+(?=\()/g)) {
      const nth = code.slice(0, word.index).split(word[0]).length - 1
      let at = -1
      for (let i = 0; i <= nth; i++) at = runs.indexOf(word[0], at + 1)
      assert.equal(columnOf(runs, code, at), word.index, `${word[0]} in ${code}`)
    }
  }
  assert.equal(columnOf('a()', 'a()', 50), 3, 'comes to an end')
})

test('a line moves with the edits around it, until it is edited itself', () => {
  const code = 'a\nbc\nd'
  assert.equal(moved(code, code, 2), 2)
  assert.equal(moved(code, 'a\nnew\nbc\nd', 2), 6)
  assert.equal(moved(code, 'bc\nd', 2), 0)
  assert.equal(moved(code, 'a\nbc\nd e', 2), 2)
  assert.equal(moved(code, 'a\nbc!\nd', 2), undefined)
  assert.equal(moved(code, 'a\n bc\nd', 2), undefined)
  assert.equal(moved(code, 'a bc\nd', 2), undefined)
  assert.equal(moved(code, '', 2), undefined)
})

test('where a line has moved to, there is that line', () => {
  const some = fc.array(fc.constantFrom('a', 'b', '\n'), { maxLength: 12 }).map((c) => c.join(''))
  const lineAt = (text, at) => text.slice(at).split('\n')[0]
  fc.assert(fc.property(some, some, some, some, fc.nat(), (before, old, fresh, after, pick) => {
    const [from, to] = [before + old + after, before + fresh + after]
    const starts = [0, ...[...from.matchAll(/\n/g)].map((m) => m.index + 1)]
    const start = starts[pick % starts.length]
    const at = moved(from, to, start)
    if (at === undefined) return
    assert.ok(!at || to[at - 1] === '\n')
    assert.equal(lineAt(to, at), lineAt(from, start))
  }), { seed: 1, numRuns: 2000 })
})

test('leaves out what says nothing', () => {
  const short = (message) => wording(message).short
  assert.equal(short("Uncaught TypeError: Failed to execute 'fillRect' on 'CanvasRenderingContext2D': 4 arguments required, but only 3 present."), '4 arguments required, but only 3 present')
  assert.equal(short("Uncaught SyntaxError: Failed to execute 'write' on 'Document': Unexpected identifier 'y'"), "Unexpected identifier 'y'")
  assert.equal(wording("Uncaught SyntaxError: Failed to execute 'write' on 'Document': Unexpected token").full, 'SyntaxError: Unexpected token')
  assert.equal(short('TypeError: Failed to fetch'), 'Failed to fetch')
  assert.equal(short('Uncaught Error: '), 'Error: ')
  assert.equal(short('Uncaught null'), 'null')
})

test('finds the line, whatever the dot reports', () => {
  const dot = { title: '', html: '<p>', css: '', md: '', js: 'a\nb\nc' }
  const at = (message, stack, more = {}) => {
    const { field, line } = find({ error: [message, stack], js: dot.js, dot, ...more })
    return [field, line?.start]
  }
  assert.deepEqual(at('Error: x', 'Error: x\n at f (dot.js:3:1)\n at dot.js:4:1'), ['js', 2], 'the innermost')
  assert.deepEqual(at('x', 'f@dot.js:4:1\n@dot.js:2:1#dot.js:4:1'), ['js', 4], 'as Firefox and Safari write it')
  assert.deepEqual(at('Uncaught SyntaxError: y', 'SyntaxError: y#dot.js:3:1'), ['js', 2], 'written into a page')
  const page = 'head\nhead\nhtml\n<script>//# sourceURL=dot.js\na\nb\nc</script>'
  assert.deepEqual(at('Uncaught SyntaxError: y', 'SyntaxError: y#dot.js:6:1', { page }), ['js', 2], 'a page that was loaded')
  assert.deepEqual(at('Uncaught SyntaxError: y', 'SyntaxError: y\n at JSON.parse\n at dot.js:3:1#dot.js:3:1', { page }), ['js', 2], 'JSON.parse')
  for (const bad of ['', 'undefined', 'dot.js:999:1', 'dot.js:0:0']) assert.deepEqual(at('x', bad), ['js', undefined])
  assert.deepEqual(find({ error: 5, js: '', dot: { ...dot, html: '<script>a' } }).field, 'html')
})
