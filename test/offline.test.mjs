// The service worker: the app opens without a server, and moves on to new versions.
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { serve } from '../bench/lib/serve.mjs'
import { createScenarios, dots, editor, makeDot, newDot, openDots, result, run, saved, tile, write } from './harness.mjs'

/** What is kept, once the service worker has all of it. */
const kept = (page) => page.evaluate(async () => {
  await navigator.serviceWorker.ready
  return (await (await caches.open('app')).keys()).map((r) => new URL(r.url).pathname).sort()
})
/** Not waitForFunction: that takes the promise of an async function for a yes. */
const until = async (check, what) => {
  for (let i = 0; i < 100; i++, await new Promise((r) => setTimeout(r, 50))) if (await check()) return
  assert.fail(`Not in time: ${what}`)
}
const controlled = (page) => page.waitForFunction(() => navigator.serviceWorker.controller)

test('the service worker keeps the page and all its files, and changes with them', () => {
  const code = readFileSync('dist/sw.js', 'utf8')
  assert.match(code, /^\/\/ [0-9a-f]{16}\n/)
  assert.doesNotMatch(code, /__FILES__/)
  for (const file of readdirSync('dist/assets')) assert.ok(code.includes(`"/assets/${file}"`), file)
})

describe('offline', { concurrency: 4 }, () => {
  const { scenario } = createScenarios()

  scenario('after one visit all works without a connection', async (page, context) => {
    await makeDot(page, 'Oak', '<p>1</p>')
    await controlled(page)
    await context.setOffline(true)
    await page.reload()
    await result(page).getByText('1').waitFor()
    await editor(page, 'HTML').fill('<p>2</p>')
    await result(page).getByText('2').waitFor()
    // The suggestions, the types in the worker, and formatting: each is a file of its own.
    await write(page, 'JS', '', 'document.que')
    await page.getByRole('option', { name: 'querySelector', exact: false }).first().waitFor()
    await page.keyboard.press('Escape')
    await editor(page, 'JS').fill('if(1){a()}')
    await run(page, 'Format')
    await page.waitForFunction(() => document.querySelector('[aria-label="JS code"]').value.includes('if (1) {'))
    await editor(page, 'JS').fill('')
    await saved(page)
    await newDot(page)
    await openDots(page)
    await tile(page, 'Oak').click()
    await result(page).getByText('2').waitFor()
    // In a tab of its own, from the address alone.
    const other = await context.newPage()
    await other.goto(new URL('/', page.url()).href)
    await openDots(other)
    await tile(other, 'Oak').waitFor()
    await dots(other).getByRole('button', { name: 'Log in with AT Protocol' }).click()
    await other.getByLabel('Your handle').fill('fern.example')
    await other.keyboard.press('Enter')
    await other.locator('#account').getByText('You are offline.').waitFor()
  }, { offline: true })

  scenario('a downloaded update waits, then reloads offline with the last edit', async (page, context) => {
    await controlled(page)
    const old = await kept(page)
    const dir = mkdtempSync(join(tmpdir(), 'dotsixteen-'))
    const site = await serve('dist')
    try {
      // A site of its own, because the other tests share theirs. The new version has another page and another palette.
      cpSync('dist', dir, { recursive: true })
      const palette = readdirSync(join(dir, 'assets')).find((f) => f.startsWith('palette-'))
      cpSync(join(dir, 'assets', palette), join(dir, 'assets/palette-new.js'))
      rmSync(join(dir, 'assets', palette))
      for (const file of ['index.html', 'sw.js']) writeFileSync(join(dir, file), readFileSync(join(dir, file), 'utf8').replaceAll(palette, 'palette-new.js').replace('<noscript>dotsixteen', '<noscript>Newer dotsixteen'))
      const isNew = (page) => page.evaluate(() => document.querySelector('noscript').textContent.startsWith('Newer'))

      const tab = await context.newPage()
      await tab.goto(site.url)
      await controlled(tab)
      assert.deepEqual(await kept(tab), old)
      site.deploy(dir)
      await tab.reload()
      assert.equal(await isNew(tab), false, 'from the cache, at once')
      await openDots(tab)
      const update = dots(tab).getByRole('button', { name: 'Update', exact: true })
      await update.waitFor()
      assert.equal(await isNew(tab), false, 'the downloaded update has not taken over')
      await tab.keyboard.press('Escape')
      await editor(tab, 'HTML').fill('<p>Kept through the update</p>')
      await openDots(tab)
      assert.ok((await kept(tab)).includes(`/assets/${palette}`), 'this page may still need it')
      assert.equal(await tab.evaluate((f) => fetch(`/assets/${f}`).then((r) => r.status), palette), 200, 'although the server has it no more')

      await context.setOffline(true)
      await Promise.all([tab.waitForEvent('framenavigated', (frame) => frame === tab.mainFrame()), update.click()])
      await result(tab).getByText('Kept through the update').waitFor()
      assert.equal(await isNew(tab), true)
      await openDots(tab)
      assert.equal(await update.isVisible(), false)
      await tab.close()
      const next = await context.newPage()
      await next.goto(site.url)
      assert.equal(await isNew(next), true)
      await until(async () => !(await kept(next)).includes(`/assets/${palette}`), 'the old file is gone')
      assert.equal((await kept(next)).length, old.length)
      await openDots(next)
    } finally {
      site.close()
      rmSync(dir, { recursive: true })
    }
  }, { offline: true })

  scenario('a 404 that the browser has kept does not keep the app from being installed', async (page, context) => {
    const dir = mkdtempSync(join(tmpdir(), 'dotsixteen-'))
    cpSync('dist', dir, { recursive: true })
    const types = readdirSync(join(dir, 'assets')).find((f) => f.startsWith('types-'))
    rmSync(join(dir, 'assets', types))
    const site = await serve(dir)
    try {
      const tab = await context.newPage()
      await tab.goto(`${site.url}/icon.svg`) // On the site, but without the app.
      const ask = () => tab.evaluate((f) => fetch(`/assets/${f}`).then((r) => r.status), types)
      assert.equal(await ask(), 404)
      site.deploy('dist')
      assert.equal(await ask(), 404, 'the browser has kept it')
      await tab.goto(site.url)
      await controlled(tab)
      assert.ok((await kept(tab)).includes(`/assets/${types}`))
      assert.equal(await ask(), 200)
    } finally {
      site.close()
      rmSync(dir, { recursive: true })
    }
  }, { offline: true })

  scenario('can be installed', async (page, context) => {
    const cdp = await context.newCDPSession(page)
    const { url, errors, data } = await cdp.send('Page.getAppManifest')
    assert.equal(new URL(url).pathname, '/manifest.webmanifest')
    assert.deepEqual(errors, [])
    assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, [])
    const sizes = await page.evaluate((icons) => Promise.all(icons.map(async ({ src }) => {
      const image = new Image()
      image.src = src
      await image.decode()
      return image.naturalWidth === image.naturalHeight && image.naturalWidth
    })), JSON.parse(data).icons)
    assert.ok(sizes[0])
    assert.equal(sizes[1], 512)
  }, { offline: true })

  scenario('only answers for the app', async (page) => {
    await controlled(page)
    const answers = await page.evaluate(() => Promise.all(['/licenses.txt', '/embed/', '/client-metadata.json'].map((f) => fetch(f).then((r) => r.status))))
    assert.deepEqual(answers, [200, 200, 200])
    const files = await kept(page)
    assert.ok(files.every((f) => f === '/' || f.startsWith('/assets/')), files.join())
  }, { offline: true })
})
