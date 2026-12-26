// The build cuts acorn down, see packages/dot/build/acorn.ts. What is left has to parse the same.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as full from 'acorn'
import { slim } from '../packages/dot/build/acorn.ts'

const source = readFileSync(new URL('../node_modules/acorn/dist/acorn.mjs', import.meta.url), 'utf8')
const cut = await import(`data:text/javascript,${encodeURIComponent(slim(source))}`)
const parse = (acorn, code) => {
  try {
    return JSON.stringify(acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' }))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return 'SyntaxError'
  }
}

test('gives the same tree as all of acorn', () => {
  const programs = [source, 'é = 1', '𠮷 = 1', 'let aé·b, ℘, a\u200d', 'class A { #é = 1; static { this.#é } }', '\\u{20BB7} = 1', 'x = a / b / c', 'x = /[/]\\//dgimsuy', 'x = /[\\p{L}--[a-z]]/v', 'x = /(?<é>a)\\k<é>/u']
  for (const code of programs) {
    assert.notEqual(parse(full, code), 'SyntaxError', code.slice(0, 50))
    assert.equal(parse(cut, code), parse(full, code), code.slice(0, 50))
  }
})

test('refuses the same', () => {
  for (const code of ['x = /(/', 'x = /a/zz', 'x = /a/gg', 'x = /a/uv', 'x = /\\p{Nope}/u', 'x = /[b-a]/', 'x = /a', '€ = 1', 'a€ = 1', '1é', '1𠮷', '·a = 1', '\u200da = 1', '\ud800 = 1', 'let', '#', 'a\\'])
    for (const acorn of [full, cut]) assert.equal(parse(acorn, code), 'SyntaxError', code)
})

test('stops if acorn is not what it was', () => {
  assert.throws(() => slim(source.replace('// Validate pattern', '')), /acorn has changed/)
})

test('is what the build has', () => {
  for (const dir of ['assets', 'embed/assets']) {
    const at = new URL(`../dist/${dir}/`, import.meta.url)
    const workers = readdirSync(at).filter((file) => /^worker-.*\.js$/.test(file))
    assert.equal(workers.length, 1)
    const code = readFileSync(new URL(workers[0], at), 'utf8')
    assert.match(code, /ID_Continue/)
    assert.doesNotMatch(code, /regexp_eat/)
  }
})
