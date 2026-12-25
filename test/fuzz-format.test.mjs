// Formatting works on whatever is in the editors, also half-typed code: any piece of real code keeps
// all its characters but whitespace, and the cursor stays next to the same one.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as fc from 'fast-check'
import { format } from '../packages/dot/src/format.ts'
import { follow } from '../apps/dotsixteen/src/core/formatting.ts'
import { check, mostlyChecked } from './fuzz.mjs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const TRICKY = ['`a ${b ? `c ${"}"}` : 1}\n  d`', '/[/\\]"]+/v', '// a\n', '/* " */', "'", '<b>x</b><i>', '<!-- ', '<pre> \n a', '<script>', '</script>', '<style>a{', '\r\n', '\u2028', '\u00a0', '😀', '@media (', '{', '}', ';', '\t']
const SAMPLES = [
  ...['apps/dotsixteen/src/core/knob.css', 'apps/dotsixteen/src/core/palette.css'].map((path) => ({ language: 'css', code: read(path) })),
  ...['apps/dotsixteen/index.html', 'bench/editors/own.html', 'bench/result/strategies.html'].map((path) => ({ language: 'html', code: read(path) })),
  ...['dev', 'fresh', 'holdout'].flatMap((dir) => readdirSync(new URL(`../bench/types/${dir}`, import.meta.url)).map((file) => ({ language: 'js', code: read(`bench/types/${dir}/${file}`) }))),
]
const share = fc.double({ min: 0, max: 1, noNaN: true })
const letters = (s) => s.replace(/\s+/g, '')

let checked = 0
let refused = 0
test('formatting keeps all characters, and the cursor its place', async (t) => {
  await check(t, 1000, fc.property(
  fc.constantFrom(...SAMPLES), share, share, share, share, fc.array(fc.constantFrom(...TRICKY), { maxLength: 3 }),
  ({ language, code }, from, to, at, caret, tricky) => {
    const piece = code.slice(Math.min(from, to) * code.length, Math.max(from, to) * code.length)
    const before = piece.slice(0, at * piece.length) + tricky.join('') + piece.slice(at * piece.length)
    let after
    try {
      after = format({ [language]: before })[language]
    } catch (error) {
      // Better than losing a character, but only for the odd case.
      if (!error.message.startsWith('More than spaces')) throw error
      return void refused++
    }
    checked++
    assert.equal(letters(after), letters(before))
    const offset = Math.floor(caret * before.length)
    const now = follow(before, after, offset)
    assert.equal(letters(after.slice(0, now)), letters(before.slice(0, offset)))
    if (/\S/.test(before[offset] ?? '')) assert.equal(after[now], before[offset])
  },
))
  mostlyChecked(checked, refused, 0.01)
})
