// The recent dots, without a browser. What fuzz-dots.test.mjs found.
import assert from 'node:assert/strict'
import { test } from 'node:test'

test('a save that storage refuses deletes no other dot', async () => {
  const items = new Map()
  let refuse = false
  globalThis.localStorage = {
    getItem: (key) => items.get(key) ?? null,
    removeItem: (key) => items.delete(key),
    setItem(key, value) {
      if (refuse) throw new DOMException('Disk full')
      items.set(key, value)
    },
  }
  const { recentDots, rememberDot } = await import('../apps/dotsixteen/src/core/dots.ts')
  for (let i = 0; i < 50; i++) rememberDot(`id${i}`, '', '1abc')
  const before = [...items]
  refuse = true
  rememberDot('another', '', '1def')
  assert.deepEqual([...items], before)
  assert.equal(recentDots().length, 50)
})
