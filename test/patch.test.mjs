// A patched page must equal a reloaded one, whatever the edit. (Dots with <template> always reload.)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { patch } from '../src/core/patch.ts'

test('patching gives the same page as parsing anew', { timeout: 40_000 }, async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const seed = Number(process.env.SEED ?? Date.now() % 1e9)
  const result = await page.evaluate(([source, seed]) => {
    const patch = eval(`(${source})`)
    let s = seed
    const random = (n) => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) % n
    const PIECES = ['<p>', '</p>', '<div class="a">', '<div id=b title="x y">', '</div>', 'text ', '&amp;', '\n', '<b>', '</b>', '<li>one', '<ul>', '</ul>', '<!-- c -->', '<br>', '<table><tr><td>1', '</table>',
      '<', '>', '"', '<img alt=">">', '<svg><path d="M0 0"/></svg>', '<input value=1>', '<body class="k">', '<h1 "=1 @x=2>', '<textarea>', '</textarea>', '<style>p{}</style>', '<select><option>a', '<!--', '-->']
    const parse = (html) => new DOMParser().parseFromString(`<body>${html}\n<script><\/script></body>`, 'text/html').body
    const looks = (body) => body.outerHTML
    let count = 0
    for (const end = performance.now() + 8000; performance.now() < end; ) {
      const parts = Array.from({ length: 3 + random(25) }, () => PIECES[random(PIECES.length)])
      let html = parts.join('')
      const live = parse(html)
      for (let i = 0; i < 6; i++) {
        const at = random(html.length + 1)
        const next = html.slice(0, at) + [PIECES[random(PIECES.length)], 'x', ''][random(3)] + html.slice(at + random(8))
        try {
          patch(live, parse(html), parse(next))
        } catch (e) {
          return { error: String(e), html, next }
        }
        if (!live.isEqualNode(parse(next))) // Ignores the order of attributes, as HTML does.
          return { html, next, live: looks(live), fresh: looks(parse(next)) }
        html = next
        count++
      }
    }
    return { count }
  }, [patch.toString(), seed])
  await browser.close()
  assert.ok(result.count > 1000, `seed ${seed}: ${JSON.stringify(result, null, 1)}`)
})
