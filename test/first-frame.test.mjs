// The first frame: index.html shows before its script has arrived, so what it guesses has to be what the script then does.
import assert from 'node:assert/strict'
import { describe } from 'node:test'
import { createScenarios, makeDot } from './harness.mjs'

/** Where the parts are that the first frame shows. */
const places = (page) => page.evaluate(() => Object.fromEntries(['.bar', '.logo', '.copy', '.sheet', '#html h2', '[role=separator]', '#result'].map((part) => {
  const { x, y, width, height } = document.querySelector(part).getBoundingClientRect()
  return [part, [x, y, width, height]]
})))
const open = async (page, url) => {
  await page.goto('about:blank') // Another hash alone would not load it again.
  await page.goto(url)
}
/** As it is while the script is still on its way. */
async function openWithoutScript(page, url) {
  await page.route((at) => at.pathname === '/', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replace(/<script type="module">[^]*<\/script>/, '') })
  })
  await open(page, url)
  await page.unrouteAll()
}
/** Opens a page without its script, and then with it. Nothing may move. Returns where things are. */
async function firstFrame(page, url) {
  await openWithoutScript(page, url)
  assert.equal(await page.locator('textarea').count(), 0)
  const first = await places(page)
  await open(page, url)
  await page.locator('textarea').first().waitFor({ state: 'attached' })
  assert.deepEqual(first, await places(page), url)
  return first
}

describe('first frame', { concurrency: 4 }, () => {
  const { scenario } = createScenarios()

  for (const [shape, viewport] of [['wide', { width: 1100, height: 700 }], ['tall', { width: 390, height: 700 }]]) {
    scenario(`nothing moves when the script arrives, in a ${shape} window`, async (page) => {
      const origin = new URL('/', page.url()).href
      await makeDot(page, 'Oak', '<p>1</p>')
      const link = page.url()
      for (const url of [origin, link]) await firstFrame(page, url)
      await page.getByRole('separator').press('End')
      await firstFrame(page, link)
      // From someone else.
      await page.evaluate(() => localStorage.clear())
      assert.deepEqual((await firstFrame(page, link))['.sheet'], [0, 0, 0, 0], 'only the result')
    }, { viewport })
  }

  scenario('a preview tab shows nothing of the app', async (page) => {
    await openWithoutScript(page, new URL('/#view=1', page.url()).href)
    assert.equal(await page.locator('#app').isVisible(), false)
  }, { checked: true }) // Nothing to check: it is empty.
})
