import assert from 'node:assert/strict'
import { test } from 'node:test'
import { guardLoops } from '../packages/dot/src/loops.ts'

/** Runs guarded code; the guard counts and stops at 100. */
const run = (code) => {
  let calls = 0
  const guard = () => { if (++calls > 100) throw new Error('stopped') }
  const value = new Function('__loop', guardLoops(`(() => {${code}})`).replace(/^/, 'return ') + '()')(guard)
  return { value, calls }
}

test('keeps the meaning of every kind of loop', () => {
  assert.deepEqual(run('let s = 0; for (let i = 0; i < 3; i++) s += i; return s'), { value: 3, calls: 3 })
  assert.deepEqual(run('let s = 0; a: for (const x of [1, 2, 3]) { while (true) { s += x; continue a } } return s'), { value: 6, calls: 6 })
  assert.deepEqual(run('let i = 0; do i++; while (i < 4) return i'), { value: 4, calls: 4 })
  assert.deepEqual(run('let k = ""; for (const x in { a: 1, b: 2 }) k += x; return k'), { value: 'ab', calls: 2 })
  assert.deepEqual(run('if (false) while (true); else return 1'), { value: 1, calls: 0 })
})

test('stops endless loops, even around a try/catch', () => {
  assert.throws(() => run('while (true);'), /stopped/)
  assert.throws(() => run('for (;;) { try { throw 1 } catch {} }'), /stopped/)
})

test('leaves strings, comments and broken code alone', () => {
  for (const code of ['"while (true) {}"', '// for (;;)', 'while (', '`for (;;) ${1}`']) assert.equal(guardLoops(code), code)
})

test('guards modules too', () => {
  assert.equal(guardLoops('import a from "a"\nwhile (await a()) a()'), 'import a from "a"\nwhile (await a()) {__loop();a()}')
})
