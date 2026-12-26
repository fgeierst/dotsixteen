// Prototype: images of dots for social cards, 1200 x 630, made in two ways.
//   screenshot   a headless browser looks at the page, as a Cloudflare Worker could with its Browser Rendering
//   snapshot     the browser of the author draws it on a canvas, see snapshot.mjs
// Both show the same moment and the same part, which picture.ts finds, as for the list of dots.
//
//   FONT=<any .woff2> node bench/cards/run.mjs <folder for the images>
//
// Without FONT, the dot with a font from elsewhere falls back in both, and shows no difference.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { build } from 'vite'
import samples from './samples.mjs'
import { snapshot } from './snapshot.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const out = process.argv[2]
if (!out) throw new Error('Usage: node bench/cards/run.mjs <folder>')
mkdirSync(out, { recursive: true })

const [{ output: [{ code }] }] = await build({
  configFile: false, logLevel: 'error', publicDir: false,
  build: { write: false, target: 'esnext', lib: { entry: join(import.meta.dirname, 'page.ts'), formats: ['iife'], name: 'Card' } },
})
// The dot thinks its window is 800 wide, so that text is not tiny on the card.
const PAGE = `<!doctype html><style>body{margin:0}main{position:relative;width:1200px;height:630px;overflow:hidden;background:#fff}iframe{width:800px;height:420px;border:0;transform-origin:0 0;opacity:0}</style><main></main>`
const PHOTO = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#8cf"/><circle cx="230" cy="50" r="25" fill="#fd0"/><path d="M0 200 100 80 180 200zM120 200 210 110 300 200z" fill="#384"/></svg>'
const FONT = process.env.FONT // Any .woff2.

const browser = await chromium.launch()
const rows = []
for (const [i, [title, html, css, js]] of samples.entries()) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 630 } })
  await context.route('https://card.test/', (route) => route.fulfill({ contentType: 'text/html', body: PAGE }))
  await context.route('https://other.test/**', (route) => route.request().url().endsWith('svg')
    ? route.fulfill({ contentType: 'image/svg+xml', body: PHOTO })
    : FONT ? route.fulfill({ contentType: 'font/woff2', headers: { 'Access-Control-Allow-Origin': '*' }, body: readFileSync(FONT) }) : route.abort())
  const page = await context.newPage()
  const began = performance.now()
  await page.goto('https://card.test/')
  await page.addScriptTag({ content: code })
  // The app would have the dot tell this along with the part.
  await page.exposeFunction('colorOf', () => page.frames()[1].evaluate(() => {
    const [root, body] = [document.documentElement, document.body].map((el) => getComputedStyle(el))
    if (root.backgroundImage + body.backgroundImage !== 'nonenone') return ''
    return [root, body].map((css) => css.backgroundColor).find((color) => color !== 'rgba(0, 0, 0, 0)') ?? '#fff'
  }).catch(() => '')) // It went to another page.
  const crop = await page.evaluate(([html, css, js]) => Card.showCard(html, css, js, colorOf), [html, css, js])
  const row = { title, crop: crop ? `${Math.round(crop.width)} px` : 'none' }
  rows.push(row)
  if (crop && page.frames()[1]) {
    const png = await page.screenshot({ path: join(out, `${i}-screenshot.png`) })
    row['screenshot ms'] = Math.round(performance.now() - began)
    row['PNG kB'] = +(png.length / 1000).toFixed(1)
    const frame = page.frames()[1]
    const start = performance.now()
    try {
      const made = await Promise.race([frame.evaluate(snapshot, crop), new Promise((_, no) => setTimeout(no, 10_000, new Error('took over 10 s')))])
      row['snapshot ms'] = Math.round(performance.now() - start)
      row['WebP kB'] = +(made.webp / 1000).toFixed(1)
      writeFileSync(join(out, `${i}-snapshot.png`), Buffer.from(made.png, 'base64'))
      // How many pixels are clearly different. Antialiasing does not count.
      row['% different'] = await page.evaluate(async ([a, b]) => {
        const [one, two] = await Promise.all([a, b].map(async (data) => {
          const image = await createImageBitmap(new Blob([Uint8Array.fromBase64(data)]))
          const context = new OffscreenCanvas(1200, 630).getContext('2d')
          context.drawImage(image, 0, 0)
          return context.getImageData(0, 0, 1200, 630).data
        }))
        let count = 0
        for (let i = 0; i < one.length; i += 4) if (Math.abs(one[i] - two[i]) + Math.abs(one[i + 1] - two[i + 1]) + Math.abs(one[i + 2] - two[i + 2]) > 90) count++
        return +(count / 7560).toFixed(2)
      }, [png.toString('base64'), made.png])
    } catch (error) {
      row.failed = error.message.split('\n')[0].slice(0, 80)
    }
  }
  await context.close()
}
await browser.close()
writeFileSync(join(out, 'results.json'), JSON.stringify(rows, null, 1))
console.table(rows)
