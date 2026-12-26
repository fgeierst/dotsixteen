// The types behind the suggestions in JS: what can follow the dot at `|`?
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from 'acorn'
import { makeTypes } from '../packages/dot/build/types.ts'
import { engine } from '../packages/dot/src/types/engine.ts'

const { names } = engine(makeTypes(), parse)
const at = (code, html) => names(code.replace('|', ''), code.indexOf('|'), { html })
/** `!name`: must not be there. Without names: the type is not known, which must not become a guess. */
const cases = (title, list) => test(title, () => {
  for (const [code, expected = '', html] of list) {
    const found = at(code, html)
    if (!expected) assert.deepEqual(found, [], code)
    for (const name of expected.split(' ').filter(Boolean)) {
      assert.equal(found.includes(name.replace('!', '')), !name.startsWith('!'), `${name} in\n${code}\n${found.slice(0, 20)}…`)
    }
  }
})

cases('knows the types of the browser', [
  ['document.|', 'querySelector createElement !push'],
  ['Math.|', 'max PI !abs2'],
  ['const audio = new AudioContext()\naudio.|', 'createOscillator !querySelector'],
  ['const c = document.createElement("canvas").getContext("2d"); c.|', 'clearRect fillStyle !getContext'],
  ['new Date().|', 'getFullYear !push'],
  ['Array.|', 'from isArray !push'],
  ['async function f() { const r = await fetch("/x"); r.| }', 'json ok !then'],
  ['fetch("/x").|', 'then !json'],
  ['new IntersectionObserver((entries) => { entries[0].| })', 'isIntersecting'],
])

cases('works out what the table leaves out', [
  ['document.body.style.color.|', 'padStart !setProperty'],
  ['document.body.style.|', 'setProperty !querySelector'],
  ['new Uint8Array(4).map((n) => n).|', 'subarray toHex byteLength'],
  ['new Float32Array(4).map((n) => n.|)', 'toFixed'],
  ['new BigInt64Array(4).filter((n) => n.|)', '!toFixed toLocaleString'],
  ['new Uint8Array(4).buffer.|', 'byteLength slice !subarray'],
  ['onresize = (e) => e.|', 'target !clientX'],
  ['window.addEventListener("wheel", (e) => e.|)', 'deltaY'],
  ['new WebSocket("wss://a").addEventListener("message", (e) => e.|)', 'data !clientX'],
  ['new Audio().addEventListener("click", (e) => e.|)', 'pointerType'],
  ['new SharedWorker("a").addEventListener("error", (e) => e.|)', 'message'],
])

test('takes the constants of WebGL from the browser', () => {
  globalThis.WebGLRenderingContext = { ARRAY_BUFFER: 34962 }
  try {
    const { names } = engine(makeTypes(), parse)
    const code = 'document.createElement("canvas").getContext("webgl").'
    for (const name of ['ARRAY_BUFFER', 'createBuffer']) assert.ok(names(code, code.length).includes(name), name)
    assert.ok(names(code + 'ARRAY_BUFFER.', code.length + 13).includes('toFixed'))
  } finally {
    delete globalThis.WebGLRenderingContext
  }
})

cases('follows values through the code', [
  ['const list = [1].map((n) => ({ zebra: n, label: "" }))\nlist[0].|', 'zebra label !push'],
  ['const list = [1].map((n) => ({ zebra: n, label: "" }))\nlist[0].label.|', 'toUpperCase !zebra'],
  ['const a = []\na.push({ x: 1 })\nfor (const p of a) p.|', 'x !push'],
  ['const make = () => ({ speed: 1 })\nconst { speed } = make()\nspeed.|', 'toFixed'],
  ['class Ball { r = 1; move() { this.| } }', 'r move'],
  ['class A { a() {} }\nclass B extends A { b() {} }\nnew B().|', 'a b'],
  ['function Ball() { this.r = 1 }\nBall.prototype.move = function () {}\nnew Ball().|', 'r move'],
  ['const draw = (p) => p.|\ndraw({ x: 1 })', 'x'],
  ['const m = new Map([["a", { x: 1 }]])\nm.get("a").|', 'x !get'],
  ['const s = 1 > 2 ? "a" : "b"; s.|', 'padStart'],
  ['/** @param {HTMLCanvasElement} c */\nfunction f(c) { c.| }', 'getContext'],
])

cases('takes the nearest variable of that name', [
  ['const x = []\n{ const x = ""; x.| }', 'padStart !push'],
  ['const top = { mine: 1 }\ntop.|', 'mine !document'],
])

cases('knows events, and elements from the HTML', [
  ['addEventListener("pointerdown", (e) => e.|)', 'pointerType'],
  ['document.querySelector("canvas").|', 'getContext'],
  ['document.getElementById("stage").|', 'getContext', '<canvas id="stage"></canvas>'],
  ['document.querySelector("#name").|', 'value !getContext', '<p id="other"><input id=name>'],
  ['document.querySelector(".card").|', 'classList !getContext', '<div class="big card"></div>'],
])

cases('says nothing about what it cannot know', [
  ['JSON.parse(x).|'], ['unknown.|'], ['const f = (p) => p.|'], ['"a.|"'], ['// document.|'], ['1.|'], ['|'], ['constructor.|'], ['const { __proto__: a } = b; a.|'],
])

cases('reads code that is not finished', [
  ['const a = [1]\na.|\nconst b = 2', 'push'],
  ['const a = [1]\nif (a.|', 'push'],
  ['const a = [1]\na.forEach((n) => { n.|', 'toFixed'],
  ['const = foo(;\nconst a = [1]\na.|', 'push'],
  ['const a = [1]\na.pu|', 'push'],
  ['const a = { b: 1, c: a.|', 'b'],
])

test('has only names that can follow a dot', () => {
  assert.deepEqual(at('({ "a-b": 1, 2: 1, c: 1, "d e": 1 }).|').filter((n) => /^[^a-z_$]/i.test(n) || /\W/.test(n)), [])
})

test('comes to an end where types go in circles', () => {
  for (const code of ['let a = b, b = a; a.|', 'const f = () => f(); f().|', 'class A extends A {}\nnew A().|', 'const a = { get a() { return this.a } }; a.a.|', 'let x = []; x = [x]; x[0].|', 'const f = (g) => g(g); f(f).|']) assert.ok(Array.isArray(at(code)), code)
})

test('the table has the size it should', () => {
  // A new TypeScript can change its files so that build/types.ts no longer understands them.
  const table = makeTypes()
  assert.ok(table.length > 150_000 && table.length < 260_000, String(table.length))
  assert.ok(table.split('\n').length > 1000)
})
