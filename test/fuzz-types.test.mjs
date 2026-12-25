// The types are asked in the middle of typing, so the code is seldom whole. Whatever it is, there is an answer, and soon.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from 'acorn'
import * as fc from 'fast-check'
import { makeTypes } from '../packages/dot/build/types.ts'
import { engine } from '../packages/dot/src/types/engine.ts'
import { check, mostlyChecked } from './fuzz.mjs'

const { names } = engine(makeTypes(), parse)
const PIECES = ['const a = ', 'let b = a', 'a.', 'b.', '.', '?.', 'this.', 'super.', 'x => x', '(a, { b, ...c }) => ', 'function f(a = b) { return a }', 'f(', 'new A()', 'class A extends B {', 'class B extends A {', 'constructor', '__proto__', 'toString', '#p = 1', 'get a() { return this.a }', 'a[0]', '[a, ...b]', '{ a, b: 1, [a]: b }', '`${a}`', '`${', '`', '"', "'", '/', '/*', '*/', '//', '(', ')', '[', ']', '{', '}', ';', ',', '\n', '=', ' ', 'a = b', 'b = a', 'for (const x of a) ', 'if (a instanceof B) ', 'typeof a === "string" && ', 'await ', 'yield ', 'async ', 'return ', 'a.push(a)', 'a.map((x) => x)', 'document.querySelector("#a")', 'addEventListener("click", (e) => e.', '/** @type {A} */', '/** @param {string} a */', 'export default ', 'import a from "b"', 'Object.assign(a, b)', '😀', '\u2028']
/** Whole lines that depend on each other, in circles too. */
const LINES = ['let a = b', 'var b = a', 'var a = [1, { a: "" }]', 'var b = { a, b: () => a, get c() { return this.b() } }', 'a = a.b', 'b = [a, ...b]', 'function f(a, b = a) { return f(b) ?? a.b }', 'var g = (x) => x(g)', 'g(f); f(a, g)', 'class A extends B { a = b; b() { return this.a.b } }', 'var B = class extends A { static a = new B() }', 'function C() { this.a = new A() }\nC.prototype.b = () => new C()', 'for (const c of b) a = c', 'a.push(b); b.b = a', 'var { a, ...b } = b', 'a = new A().b().a', 'a = new Map([[a, b]]).get(a)', 'a = await Promise.all([a, fetch(b)])', 'b = a.map((x) => ({ x })).reduce((s, x) => s ?? x)', 'if (typeof a === "string" || a instanceof A) b = a', 'function* h() { yield a; yield* h() }\na = [...h()]', 'a = document.querySelector("#a, .b")', 'a.addEventListener("click", (e) => { b = e })', '/** @type {A|B[]} */ var d = a', 'Object.assign(a, b, { a })']
const ASKED = ['a.', 'b.', 'a.b.', 'new A().', 'new B().a.', 'B.', 'new C().b().', 'f(a).', 'g(g).', 'd.', 'b[0].', 'a.a.a.a.']

const line = fc.constantFrom(...LINES).map((l) => l + '\n')
const asked = fc.constantFrom(...ASKED).map((l) => l + '\n;')
const programs = fc.oneof(
  { weight: 2, arbitrary: fc.array(fc.oneof({ weight: 3, arbitrary: line }, asked), { minLength: 1, maxLength: 12 }).map((all) => all.join('')) },
  fc.array(fc.oneof(line, asked, fc.constantFrom(...PIECES)), { maxLength: 30 }).map((all) => all.join('')),
)

test('fuzz: every piece of code gets an answer', async (t) => {
  let known = 0
  let checked = 0
  let slowest = 0
  await check(t, 4000, fc.property(programs, fc.nat(), fc.constantFrom('', '<p id=a class="b">', '<', '<a <b id="a'), (code, cut, html) => {
    const start = performance.now()
    // At every dot, as when it is typed, and somewhere.
    for (const offset of [...code.matchAll(/\./g)].map((m) => m.index + 1).concat(cut % (code.length + 1))) {
      const found = names(code, offset, { html })
      if (found.length) known++
      for (const name of found) assert.equal(typeof name, 'string')
    }
    checked++
    slowest = Math.max(slowest, performance.now() - start)
  }))
  t.diagnostic(`${known} lists, slowest program ${slowest.toFixed(0)} ms`)
  mostlyChecked(known, checked - Math.min(known, checked), 0.9)
  assert.ok(slowest < 2000, `${slowest} ms`)
})
