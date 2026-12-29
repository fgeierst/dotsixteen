// The editor's own behavior, in the built app.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import { serve } from '../bench/lib/serve.mjs'
import { iterations, seed as firstSeed } from './fuzz.mjs'
import { COLORS } from '../packages/dot/src/colors.ts'
import { learnColors } from '../packages/dot/src/editor/languages.ts'
import { createTokenizer, tokenize } from '../packages/dot/src/editor/tokenize.ts'

let browser, page, srv
before(async () => {
  srv = await serve('dist')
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
  // Loads after the first focus.
  if (keys.some((k) => /^Alt\+|Space$/.test(k))) await page.waitForFunction(() => document.activeElement.hasAttribute('aria-autocomplete'))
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
  ['comments with # too', 'JS', '  a|', ['ControlOrMeta+#'], '  // a|'],
  ['comments HTML', 'HTML', '<p>|', ['ControlOrMeta+/'], '<!-- <p> -->|'],
  ['uncomments CSS', 'CSS', '/* a: b; */|', ['ControlOrMeta+/'], 'a: b;|'],
  ['uncomments only the start of the line', 'JS', '//foo // bar|', ['ControlOrMeta+/'], 'foo // bar|'],
  ['uncomments CSS without spaces', 'CSS', '/*a*/|', ['ControlOrMeta+/'], 'a|'],
  ['keeps the caret in its place when commenting', 'CSS', 'col|or: red', ['ControlOrMeta+/'], '/* col|or: red */'],
  ['and when uncommenting', 'CSS', '  /* col|or: red */', ['ControlOrMeta+/'], '  col|or: red'],
  ['does not close a tag inside an attribute', 'HTML', '<p title="a|"', ['>'], '<p title="a>|"'],
  ['closes a tag with > in an attribute', 'HTML', '<p title="a>b"|', ['>'], '<p title="a>b">|</p>'],
  ['undoes a closed pair in one step', 'JS', 'f|', ['(', 'ControlOrMeta+z'], 'f|'],
  ['moves a line up, with the caret', 'JS', 'a\nb\nc|d', ['Alt+ArrowUp'], 'a\nc|d\nb'],
  ['moves a line down', 'JS', 'a|b\nc\nd', ['Alt+ArrowDown'], 'c\na|b\nd'],
  ['moves a line and back', 'JS', 'a\nb|\nc', ['Alt+ArrowUp', 'Alt+ArrowDown'], 'a\nb|\nc'],
  ['moves a line past empty ones', 'JS', '\n\na|', ['Alt+ArrowUp', 'Alt+ArrowUp'], 'a|\n\n'],
  ['moves an empty line', 'JS', '|\na', ['Alt+ArrowDown'], 'a\n|'],
  ['moves selected lines', 'JS', 'a\nb‹b\nc›c\nd', ['Alt+ArrowUp'], 'b‹b\nc›c\na\nd'],
  ['does not take the line after the selection along', 'JS', '‹a\n›b\nc', ['Alt+ArrowDown'], 'b\n‹a\n›c'],
  ['moves whole lines to the end', 'JS', '‹a\n›b', ['Alt+ArrowDown'], 'b\n‹a›'],
  ['leaves the first line at the top', 'JS', 'a|\nb', ['Alt+ArrowUp'], 'a|\nb'],
  ['leaves the last line at the bottom', 'JS', 'a\n|b', ['Alt+ArrowDown'], 'a\n|b'],
  ['undoes a moved line in one step', 'JS', 'abc\nxyz|', ['Alt+ArrowUp', 'ControlOrMeta+z', 'End'], 'abc\nxyz|'],
  ['suggests before the first letter, if asked', 'CSS', 'a {\n  position: |\n}', ['Control+Space', 'Tab'], 'a {\n  position: fixed|\n}'],
  ['suggests in an empty line, if asked', 'CSS', 'a {\n|\n}', ['Control+Space', 'Tab'], 'a {\naccent-color: |;\n}'],
  ['undoes a block', 'JS', '{|}', ['Enter', 'ControlOrMeta+z'], '{|}'],
]
for (const [name, language, start, keys, expected] of cases) test(name, async () => assert.equal(await type(language, start, ...keys), expected))

// With events of our own: the tests share the system's clipboard, and only one of them may write to it.
test('cuts the line if nothing is selected, and pastes it as a line', async () => {
  await type('JS', 'a|', 'Alt+ArrowUp') // Loaded by now.
  const area = page.getByRole('textbox', { name: 'JS code' })
  const act = async (start, action, text) => {
    const at = start.indexOf('|')
    if (start) await area.fill(start.replace('|', ''))
    return area.evaluate((el, [at, action, text]) => {
      if (at >= 0) el.setSelectionRange(at, at)
      const clipboardData = new DataTransfer()
      if (action === 'cut') el.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', ctrlKey: true, bubbles: true, cancelable: true }))
      else clipboardData.setData('text/plain', text)
      const ours = !el.dispatchEvent(new ClipboardEvent(action, { clipboardData, bubbles: true, cancelable: true }))
      return [ours, clipboardData.getData('text/plain'), `${el.value.slice(0, el.selectionStart)}|${el.value.slice(el.selectionEnd)}`]
    }, [at, action, text])
  }
  assert.deepEqual(await act('a\n  b|b\nc', 'cut'), [true, '  bb\n', 'a\n|c'])
  assert.deepEqual(await act('xy|z', 'paste', '  bb\n'), [true, '  bb\n', '  bb\nxy|z'], 'above the line with the caret')
  assert.deepEqual(await act('xy|z', 'paste', '  bb\r\n'), [true, '  bb\r\n', '  bb\nxy|z'], 'as Windows gives it back')
  assert.equal((await act('xy|z', 'paste', 'other\n'))[0], false, 'all else is up to the browser')
  assert.deepEqual(await act('a\nb|', 'cut'), [true, 'b\n', 'a|'], 'the last line')
  assert.deepEqual(await act('a|', 'cut'), [true, 'a\n', '|'], 'the only line')
  assert.equal((await act('|', 'cut'))[0], false, 'nothing to cut')
})

const show = (text, language) => tokenize(text, language).map(([a, b, g]) => `${g}:${text.slice(a, b)}`)

test('tokenizes the three languages, nested ones included', () => {
  assert.deepEqual(show('const a = `x${1}` // c', 'js'), ['keyword:const', 'property:a', 'string:`x${', 'number:1', 'string:}`', 'comment:// c'])
  assert.deepEqual(show('i<n; let b', 'js'), ['keyword:let', 'property:b'])
  assert.deepEqual(show('p { color: red }', 'css'), ['tag:p', 'property:color'])
  learnColors(COLORS)
  assert.deepEqual(show('p { color: red }', 'css'), ['tag:p', 'property:color', 'color:red'])
  assert.deepEqual(show('.red { --tan: #abc; background: dark-red red-x tan }', 'css'), ['tag:.red', 'property:--tan', 'color:#abc', 'property:background', 'color:tan'])
  assert.ok(show('<style>p { top: 1px }</style>', 'html').includes('property:top'))
  assert.ok(show('<script>let x</script>', 'html').includes('keyword:let'))
})

test('colors by what a word is, not only by how it is spelled', () => {
  // Names, although they are also keywords elsewhere.
  assert.deepEqual(show('map.get(a.from, x.delete)', 'js'), ['property:get', 'property:from', 'property:delete'])
  assert.deepEqual(show('get(set)', 'js'), [])
  assert.deepEqual(show('for (const a of b) c', 'js'), ['keyword:for', 'keyword:const', 'property:a', 'keyword:of'])
  // Templates in templates, with braces in them.
  assert.deepEqual(show('`a${ { b: `c${1}` } }d` + 2', 'js'), ['string:`a${', 'property:b', 'keyword::', 'string:`c${', 'number:1', 'string:}`', 'string:}d`', 'keyword:+', 'number:2'])
  assert.deepEqual(show('"open\nlet a', 'js'), ['string:"open', 'keyword:let', 'property:a'])
  // Declarations right in an at-rule.
  assert.deepEqual(show('a { @media (width > 1px) { top: -.5em } }', 'css'), ['tag:a', 'keyword:@media', 'property:top', 'number:-.5em'])
  assert.deepEqual(show('a-1 b2 #12 #1234 1px-2', 'css'), ['number:12', 'color:#1234'])
})

test('tokenizes the attributes and elements that hold other languages', () => {
  assert.deepEqual(show('<p style="top: 1px" onclick=\'let a\' title="a &amp; b" hidden>&lt;</p>', 'html'), [
    'tag:p', 'property:style', 'string:"', 'property:top', 'number:1px', 'string:"', 'property:onclick', "string:'", 'keyword:let', 'property:a', "string:'",
    'property:title', 'string:"a &amp; b"', 'constant:&amp;', 'property:hidden', 'constant:&lt;', 'tag:p',
  ])
  // One without content does not reach to the next end tag, and a > in quotes does not end a tag.
  assert.deepEqual(show('<script src="a>b"></script><b>1</b><script>1</script>', 'html'), ['tag:script', 'property:src', 'string:"a>b"', 'tag:script', 'tag:b', 'tag:b', 'tag:script', 'number:1', 'tag:script'])
  // As in browsers, the first end tag ends it.
  assert.deepEqual(show('<style>/* </style><i>', 'html'), ['tag:style', 'comment:/* ', 'tag:style', 'tag:i'])
  assert.deepEqual(show('<title><b></title>', 'html'), ['tag:title', 'tag:title'])
})

test('tells a division from a regular expression', () => {
  const strings = (text) => tokenize(text, 'js').filter(([, , g]) => g === 'string').map(([a, b]) => text.slice(a, b))
  // Taken for one, the first would open a string at its last backtick.
  assert.deepEqual(strings('f((i * 3) / 11, `${(i) / 11}`, b)'), ['`${', '}`'])
  for (const text of ['a / b / c', 'a[0] / 2 / 3', '(a)/2/3', 'a.return / 2 / 3']) assert.deepEqual(strings(text), [], text)
  for (const text of ['x = /a/g', 'f(/a/g)', 'return /a/g', 'return/a/g', 'x => /a/g', '// a\n/a/g', 'f()\n/a/g']) assert.deepEqual(strings(text), ['/a/g'], text)
})

test('tokenizes Markdown', () => {
  assert.deepEqual(show('# Hi\n- a `b` [c](d)\n> e\n<!-- f -->', 'md'), ['tag:# Hi', 'keyword:-', 'string:`b`', 'property:[c](d)', 'comment:> e', 'comment:<!-- f -->'])
  assert.deepEqual(show('```js\n# no heading\n```\n#hash', 'md'), ['string:```js\n# no heading\n```'])
  assert.deepEqual(show('---\n# Between lines\n---', 'md'), ['tag:# Between lines'])
})

test('stays fast on hostile input', () => {
  for (const text of ['a'.repeat(50_000), '<'.repeat(50_000), '{'.repeat(5_000), '"'.repeat(20_001), 'a b '.repeat(5_000), '['.repeat(50_000), '`'.repeat(50_000), '![a]('.repeat(10_000), '`a``b```'.repeat(6_000)]) for (const l of ['html', 'css', 'js', 'md']) {
    const start = performance.now()
    tokenize(text, l)
    assert.ok(performance.now() - start < 1000, `${l} took ${(performance.now() - start).toFixed()} ms on ${text.slice(0, 5)}…`)
  }
})

test('resuming gives the same colors as starting from the top', () => {
  const samples = {
    html: '<p class="a">x &amp; y</p>\n<style>p { top: 1px }</style>\n<!-- c -->\n<script>let a = `b`</script>\n',
    css: '/* c */\n@media (width > 1px) {\n  a, b:hover { color: red; margin: 0 1px }\n}\np { top: 0 }\n',
    js: 'const a = `x${b + 1}`\n// c\nfoo(/r[/]/g, "s", 1)\n/* d\n */\nif (a) { b.c = 2 }\n',
    md: '# A `b`\n\n- [c](d) `e`\n\n```js\nlet a\n```\n<!-- f\n -->\n> g\n',
  }
  const snippets = ['`', '"', '/*', '*/', '{', '}', '<', '>', '<!--', '-->', 'let x', '\n', '${', '</style>']
  let seed
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n
  /** The color of each character of text[from, to). */
  const paint = (tokens, from, to) => {
    const colors = Array(to - from).fill('')
    for (const [a, b, g] of tokens) if (b > from) colors.fill(g, Math.max(0, a - from), b - from)
    return colors.join()
  }
  for (const [language, sample] of Object.entries(samples)) {
    seed = (firstSeed % 2147483646) + 1
    let text = sample.repeat(60)
    const resume = createTokenizer(language)
    for (let i = 0; i < iterations(300); i++) {
      const at = random(text.length)
      // Mostly insert and take it out again, as typing does, so that the text stays realistic.
      const edited = text.slice(0, at) + snippets[random(snippets.length)] + text.slice(at + random(3))
      for (const version of [edited, text]) {
        const from = random(version.length)
        const to = Math.min(version.length, from + 1500)
        assert.equal(paint(resume(version, from, to), from, to), paint(tokenize(version, language, to), from, to), `${language} edit ${i} at ${at}\nReplay it:  SEED=${firstSeed} ITERATIONS=${i + 1} node --test --test-name-pattern=resuming test/editor.test.mjs`)
      }
      if (i % 50 === 0) text = edited
    }
  }
})
