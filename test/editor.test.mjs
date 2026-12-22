// The editor's own behavior, in the built app.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import { serve } from '../bench/lib/serve.mjs'
import { tokenize } from '../src/editor/tokenize.ts'

let browser, page, srv
before(async () => {
  srv = await serve('dist/svelte')
  browser = await chromium.launch()
  page = await browser.newPage()
  await page.goto(srv.url)
})
after(async () => { await browser.close(); srv.close() })

/** `|` marks the caret; `‹` and `›` mark a selection. */
async function type(language, start, ...keys) {
  const area = page.getByRole('textbox', { name: `${language} code` })
  const [a, b] = start.includes('|') ? [start.indexOf('|'), start.indexOf('|')] : [start.indexOf('‹'), start.indexOf('›') - 1]
  await area.fill(start.replace(/[|‹›]/g, ''))
  await area.evaluate((el, [a, b]) => el.setSelectionRange(a, b), [a, b])
  for (const k of keys) await (k.length === 1 ? page.keyboard.type(k) : page.keyboard.press(k))
  const r = await area.evaluate((el) => [el.value, el.selectionStart, el.selectionEnd])
  const [v, s, e] = r
  // What the user sees is what the textarea holds.
  const painted = await area.evaluate((el) => [...el.parentElement.querySelectorAll('.code-lines > div')].map((d) => d.textContent).join('\n'))
  assert.equal(painted, v)
  return s === e ? `${v.slice(0, s)}|${v.slice(s)}` : `${v.slice(0, s)}‹${v.slice(s, e)}›${v.slice(e)}`
}

const cases = [
  ['closes brackets', 'JS', 'f|', ['('], 'f(|)'],
  ['steps over the closing one', 'JS', 'f(|)', [')'], 'f()|'],
  ['deletes an empty pair', 'JS', 'f(|)', ['Backspace'], 'f|'],
  ['leaves apostrophes in words alone', 'HTML', 'don|', ["'"], "don'|"],
  ['wraps a selection', 'JS', '‹a b›', ['('], '(‹a b›)'],
  ['does not close before a word', 'JS', '|abc', ['('], '(|abc'],
  ['closes tags', 'HTML', '<p class="a"|', ['>'], '<p class="a">|</p>'],
  ['does not close void tags', 'HTML', '<br|', ['>'], '<br>|'],
  ['keeps the indent on Enter', 'JS', '  a|', ['Enter'], '  a\n  |'],
  ['opens a block on Enter', 'JS', 'if (a) {|}', ['Enter'], 'if (a) {\n  |\n}'],
  ['opens a tag on Enter', 'HTML', '<p>|</p>', ['Enter'], '<p>\n  |\n</p>'],
  ['indents selected lines', 'CSS', '‹a\nb›', ['Tab'], '‹  a\n  b›'],
  ['outdents', 'CSS', '  a|', ['Shift+Tab'], 'a|'],
  ['comments and uncomments JS', 'JS', '  a|', ['ControlOrMeta+/'], '  // a|'],
  ['uncomments JS', 'JS', '  // a|', ['ControlOrMeta+/'], '  a|'],
  ['comments HTML', 'HTML', '<p>|', ['ControlOrMeta+/'], '<!-- <p> -->|'],
  ['uncomments CSS', 'CSS', '/* a: b; */|', ['ControlOrMeta+/'], 'a: b;|'],
  ['undoes a closed pair in one step', 'JS', 'f|', ['(', 'ControlOrMeta+z'], 'f|'],
  ['undoes a block', 'JS', '{|}', ['Enter', 'ControlOrMeta+z'], '{|}'],
]
for (const [name, language, start, keys, expected] of cases) test(name, async () => assert.equal(await type(language, start, ...keys), expected))

const show = (text, language) => tokenize(text, language).map(([a, b, g]) => `${g}:${text.slice(a, b)}`)

test('tokenizes the three languages, nested ones included', () => {
  assert.deepEqual(show('const a = `x${1}` // c', 'js'), ['keyword:const', 'property:a', 'string:`x${1}`', 'number:1', 'comment:// c'])
  assert.deepEqual(show('i<n; let b', 'js'), ['keyword:let', 'property:b'])
  assert.deepEqual(show('p { color: red }', 'css'), ['tag:p', 'property:color'])
  assert.ok(show('<style>p { top: 1px }</style>', 'html').includes('property:top'))
  assert.ok(show('<script>let x</script>', 'html').includes('keyword:let'))
})

test('stays fast on hostile input', () => {
  for (const text of ['a'.repeat(50_000), '<'.repeat(50_000), '{'.repeat(5_000), '"'.repeat(20_001), 'a b '.repeat(5_000)]) for (const l of ['html', 'css', 'js']) {
    const start = performance.now()
    tokenize(text, l)
    assert.ok(performance.now() - start < 1000, `${l} took ${(performance.now() - start).toFixed()} ms on ${text.slice(0, 5)}…`)
  }
})
