// The loop guard rewrites people's code, so: a guarded program does exactly what the
// original does, and calls the guard exactly once in every round: in front of the condition of `while`, or of the body of `for`.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as fc from 'fast-check'
import { guardLoops } from '../packages/dot/src/loops.ts'
import { check, mostlyChecked } from './fuzz.mjs'

/** Text that looks like loops, or that breaks naive offsets. */
const TRICKY = ['"while (1) {}"', "'for(;;)'", '`do ${log("😀")} while (`', '/while(1)[/]/.source', '/* for (;;) { */ 1', '"e\u0301\\r\\n"', '(() => { for (const x of it(2)) log(x) })()', '[...gen()].length', '{}.x', 'n / 2 + "/while (1)"', 'n++ / 2 / 1', '`${`${/`/.source}`}` / 1', '((a = () => { while (more()) log("d") }) => a())()']
const EXPRESSIONS = ['log(1)', 'log("b")', 'n++', 'log(n)', ...TRICKY.map((t) => `log(${t.startsWith('{') ? `(${t})` : t})`)]
const NEWLINES = ['\n', '\r\n', ' // while (x)\n', '\u2028', ' /* } */\n']

// These count the rounds: `more()` as the condition of `while`, `next()` as that of `for`, `it()`, and `enter()` in a body.
const { program } = fc.letrec((tie) => {
  const newline = fc.constantFrom(...NEWLINES)
  const expression = fc.constantFrom(...EXPRESSIONS)
  const simple = fc.tuple(expression, fc.constantFrom(';', '\n', '\r\n')).map((p) => p.join(''))
  const block = fc.tuple(newline, fc.array(tie('statement'), { maxLength: 3 })).map(([nl, all]) => `{${nl}${all.join('')}}`)
  const body = fc.oneof({ depthSize: 'small' }, fc.constant(';'), fc.constant('/["\'`]while [(/]/.test(n);'), simple, block, tie('statement'))
  const jump = fc.constantFrom('break;', 'continue;', 'break a\n', 'continue a;', 'throw "t";', 'if (n % 2) continue a; else break;')
  const loopBody = fc.oneof({ weight: 3, arbitrary: body }, { weight: 1, arbitrary: jump }, { weight: 2, arbitrary: fc.tuple(body, jump).map(([b, j]) => `{${b}${j}}`) })
  // `@` is where a label can go.
  const loop = fc.oneof(
    loopBody.map((b) => `@while (more()) ${b}`),
    loopBody.map((b) => `@while(more())${b}`),
    loopBody.map((b) => `if (true) @do ${b} while (more())\n`),
    fc.tuple(loopBody, body).map(([b, c]) => `if (true) { @do ${b} while (more()) ${c} }`),
    loopBody.map((b) => `@for (let i = 0; next(); i++) ${b}`),
    loopBody.map((b) => `@for (;next();)${b}`),
    loopBody.map((b) => `@for (const x of it(3)) ${b}`),
    loopBody.map((b) => `@for (const { y = (() => { while (more()); return 1 })() } of it(2)) ${b}`),
    loopBody.map((b) => `@for (var k in { a: 1, b: 2 }) { enter();${b} }`),
  )
  // In a function of its own, because labels of the same name cannot nest.
  const labelled = loop.map((l) => `void function () { ${l.replace('@', 'a: ')} }();`)
  const unlabelled = loop.map((l) => l.replace('@', '')).filter((l) => !/(break|continue) a/.test(l))
  return {
    statement: fc.oneof({ depthSize: 'small', withCrossShrink: true },
      { weight: 3, arbitrary: simple },
      { weight: 4, arbitrary: labelled },
      { weight: 2, arbitrary: unlabelled },
      fc.tuple(body, body).map(([a, b]) => `if (n % 2) ${a} else ${b}`),
      fc.tuple(block, block).map(([a, b]) => `try ${a} catch (e) { log(String(e)) } finally ${b}`),
      block.map((b) => `switch (n % 2) { case 0: ${b} default: log("s") }`),
      block.map((b) => `void (() => ${b})();`),
      block.map((b) => `new (class { static { (() => ${b})() } x = (() => ${b})() });`),
      block.map((b) => `void [...(function* () { yield 1; (() => ${b})() })()];`),
    ),
    program: fc.tuple(fc.constantFrom('', '"use strict";\n', '// for\r\n'), fc.array(tie('statement'), { minLength: 1, maxLength: 4 })).map(([head, all]) => head + all.join('')),
  }
})

const TOO_LONG = 'too long'
function run(code) {
  const log = []
  let entered = 0
  let guarded = 0
  let asked = 0
  let steps = 0
  const step = () => { if (++steps > 2000) throw TOO_LONG }
  const scope = {
    n: 0,
    log: (x) => { step(); log.push(String(x)) },
    more: () => { step(); entered++; return ++asked % 3 !== 0 },
    next: () => { step(); const yes = ++asked % 3 !== 0; if (yes) entered++; return yes },
    enter: () => { step(); entered++ },
    it: function* (count) { for (let i = 0; i < count; i++) { step(); entered++; yield { x: i } } },
    gen: function* () { yield* [1, 2] },
    __loop: () => { guarded++ },
  }
  let error = ''
  try {
    new Function(...Object.keys(scope), code)(...Object.values(scope))
  } catch (e) {
    error = String(e)
  }
  return { did: { log, error, entered }, guarded, entered, error }
}

test('fuzz: guarded loops behave like the original', async (t) => {
  let checked = 0
  let cut = 0
  let broken = 0
  await check(t, 3000, fc.property(program, (code) => {
    const guarded = guardLoops(code)
    const [was, is] = [run(code), run(guarded)]
    if (was.error.startsWith('SyntaxError')) {
      broken++
      return assert.match(is.error, /^SyntaxError/, 'code that does not parse still does not')
    }
    assert.deepEqual(is.did, was.did, `the same behavior, of\n${code}\nguarded:\n${guarded}`)
    // Cut off between a guard and what counts the round: only then may the counts differ.
    if (was.error === TOO_LONG) return void cut++
    assert.equal(is.guarded, is.entered, `one guard per round, in\n${guarded}`)
    checked++
  }))
  t.diagnostic(`${checked} programs fully checked, ${cut} cut off, ${broken} did not parse`)
  mostlyChecked(checked, cut + broken, 0.2)
})
