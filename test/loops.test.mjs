import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parse } from 'acorn'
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
  assert.deepEqual(run('let i = 0; if (true) for (const x of [1, 2]) if (x > 5) i = 9; else i++; else i = 7; return i'), { value: 2, calls: 2 })
  assert.deepEqual(run('let k = ""; for (const x in { a: 1, b: 2 }) k += x; return k'), { value: 'ab', calls: 2 })
  assert.deepEqual(run('if (false) while (true); else return 1'), { value: 1, calls: 0 })
})

test('stops endless loops, even around a try/catch', () => {
  assert.throws(() => run('while (true);'), /stopped/)
  assert.throws(() => run('for (;;) { try { throw 1 } catch {} }'), /stopped/)
})

test('leaves strings, comments and names alone', () => {
  for (const code of ['"while (true) {}"', "'\\'while (1)'", '// for (;;)', '/* for (;;) */', '`for (;;) ${1}`', '`${`while (1)`}while (1)`', 'Symbol.for("a")', 'a?.while(1)', 'a. while(1)', 'a\n  .\n  for(1)', 'a?. while(1)', '1..while(1)', '1.5.while(1)', 'this.#for(1)', 'class A { for(a, b) { return a } }']) assert.equal(guardLoops(code), code)
})

test('tells a regular expression from a division', () => {
  for (const before of ['', 'x = ', 'f(', '[1, ', 'if (a) ', 'if (a) {} ', 'a =>', 'return ', '`${', 'x = a ? b : ', '!', '[...', '; // a\n']) {
    for (const regexp of ['/"while (1)[/]/g', "/[/'\\]]while (1)/", '/`\\/while (1)/']) {
      const code = before + regexp
      assert.equal(guardLoops(`${code}\nwhile (b);`), `${code}\nwhile (__loop(),b);`, code)
    }
  }
  for (const value of ['a', '1', '1.', 'a[0]', 'f(1)', '"a"', '`a`', '`${1}`', 'i++', 'this', 'o.return', 'é', '({}).a']) {
    assert.equal(guardLoops(`x = ${value} / 2; while (b); x / 2`), `x = ${value} / 2; while (__loop(),b); x / 2`, value)
  }
})

test('does not take the dot of a number for that of a property', () => {
  for (const number of ['1.', '.5', '1.5', '1e3', '0x1f', '1_000']) assert.equal(guardLoops(`x = ${number}\nwhile (b);`), `x = ${number}\nwhile (__loop(),b);`)
})

test('guards modules too', () => {
  assert.equal(guardLoops('import a from "a"\nwhile (await a()) a()'), 'import a from "a"\nwhile (__loop(),await a()) a()')
  assert.equal(guardLoops('for await (const a of b) a()'), 'for await (const a of b)if(__loop());else  a()')
})

/** With all that a parser knows of the language, which loops.ts does not. */
const tree = (code) => {
  for (const sourceType of ['script', 'module']) try { return parse(code, { ecmaVersion: 'latest', sourceType }) } catch {}
}

test('finds every loop in real code, and nothing else', () => {
  let loops = 0
  for (const file of globSync('node_modules/{acorn,emmet,js-beautify,microlighter,axe-core,fast-check}/**/*.{js,mjs,cjs}')) {
    const code = readFileSync(file, 'utf8')
    if (code.startsWith('#!') || !tree(code)) continue
    const guarded = guardLoops(code)
    assert.equal(guarded.replaceAll('__loop(),', '').replaceAll('if(__loop());else ', ''), code)
    const todo = [tree(guarded) ?? assert.fail(`breaks ${file}`)]
    let found = 0
    while (todo.length) {
      const node = todo.pop()
      if (!node || typeof node !== 'object') continue
      todo.push(...Object.values(node))
      if (!/^(DoWhile|While|For|ForIn|ForOf)Statement$/.test(node.type)) continue
      found++
      const guard = /While/.test(node.type) ? node.test.expressions?.[0] : node.body.test
      assert.equal(guard?.callee?.name, '__loop', `${file}: ${guarded.slice(node.start, node.start + 100)}`)
    }
    assert.equal(guarded.split('__loop()').length - 1, found, file)
    loops += found
  }
  assert.ok(loops > 1000, `${loops} loops`)
})
