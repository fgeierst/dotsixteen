// A patched page must equal a reloaded one, whatever the edit. (Dots with <template> always reload.)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { patch } from '../packages/dot/src/patch.ts'
import { iterations, seed } from './fuzz.mjs'

test('patching gives the same page as parsing anew', async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const run = (first, cases) => page.evaluate(([source, first, cases]) => {
    const patch = eval(`(${source})`)
    let s
    const random = (n) => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) % n
    const PIECES = ['<p>', '</p>', '<div class="a">', '<div id=b title="x y">', '</div>', 'text ', '&amp;', '\n', '<b>', '</b>', '<li>one', '<ul>', '</ul>', '<!-- c -->', '<br>', '<table><tr><td>1', '</table>',
      '<', '>', '"', '<img alt=">">', '<svg><path d="M0 0"/></svg>', '<input value=1>', '<body class="k">', '<h1 "=1 @x=2>', '<textarea>', '</textarea>', '<style>p{}</style>', '<select><option>a', '<!--', '-->']
    const parse = (html) => new DOMParser().parseFromString(`<body>${html}\n<script><\/script></body>`, 'text/html').body
    const looks = (body) => body.outerHTML
    for (let seed = first; seed < first + cases; seed++) {
      s = Math.imul(seed, 2654435761) >>> 1 // One seed per case, and far apart.
      const parts = Array.from({ length: 3 + random(25) }, () => PIECES[random(PIECES.length)])
      let html = parts.join('')
      const live = parse(html)
      let old = parse(html)
      for (let i = 0; i < 6; i++) {
        const at = random(html.length + 1)
        const next = html.slice(0, at) + [PIECES[random(PIECES.length)], 'x', ''][random(3)] + html.slice(at + random(8))
        try {
          patch(live, old, parse(next))
        } catch (e) {
          return { seed, error: String(e), html, next }
        }
        const fresh = parse(next)
        if (!live.isEqualNode(fresh)) // Ignores the order of attributes, as HTML does.
          return { seed, html, next, live: looks(live), fresh: looks(fresh) }
        html = next
        old = fresh
      }
    }
  }, [patch.toString(), first, cases])
  // In parts: the browser frees no documents before a script ends.
  let result
  for (let done = 0; done < iterations(3000) && !result; done += 500) result = await run(seed + done, Math.min(500, iterations(3000) - done))
  await browser.close()
  assert.ok(!result, `${JSON.stringify(result, null, 1)}\nReplay it:  SEED=${result?.seed} ITERATIONS=1 node --test test/patch.test.mjs`)
})
