// MDN beside the code: what the server passes on, and the search and the panel in the app, with an MDN played here.
import assert from 'node:assert/strict'
import { afterEach, describe, test } from 'node:test'
import { answer } from '../apps/dotsixteen/src/server.ts'
import { accessible, createScenarios, dots, editor, openDots, press, result, said, search, settled } from './harness.mjs'

describe('the server', () => {
  const real = globalThis.fetch
  afterEach(() => { globalThis.fetch = real })
  /** Plays MDN. Returns what it was asked. */
  const play = (reply) => {
    const asked = []
    globalThis.fetch = async (url) => {
      asked.push(url)
      return reply(url)
    }
    return asked
  }
  const get = (path, options) => answer(new Request(`https://dots.example${path}`, options))

  test('passes on a page, without what the app does not show', async () => {
    const asked = play(() => Response.json({ doc: {
      mdn_url: '/en-US/docs/Web/CSS/Reference/Properties/gap', title: 'gap CSS property', short_title: 'gap', pageType: 'css-shorthand-property', baseline: { baseline: 'high', baseline_low_date: '≤2017-10-17' }, sidebarHTML: 'x',
      body: [
        { type: 'prose', value: { id: null, title: null, isH3: false, content: '<p>Gaps</p>' } },
        { type: 'browser_compatibility', value: { id: 'browser_compatibility', title: 'Browser compatibility', isH3: false, query: 'css.properties.gap' } },
        { type: 'specifications', value: { id: 'specifications', title: 'Specifications', isH3: false, specifications: [{ bcdSpecificationURL: 'https://spec.example', title: 'Gaps' }] } },
      ],
    } }))
    const response = await get('/mdn/docs/Web/CSS/gap')
    assert.deepEqual(await response.json(), {
      slug: 'Web/CSS/Reference/Properties/gap', title: 'gap', kind: 'CSS shorthand property', since: '2017-10-17', limited: false,
      parts: [
        { id: '', title: '', sub: false, html: '<p>Gaps</p>' },
        { id: 'browser_compatibility', title: 'Browser compatibility', sub: false, support: 'css.properties.gap' },
        { id: 'specifications', title: 'Specifications', sub: false, specs: [{ url: 'https://spec.example', title: 'Gaps' }] },
      ],
    })
    assert.deepEqual(asked, ['https://developer.mozilla.org/en-US/docs/Web/CSS/gap/index.json'])
    assert.equal(response.headers.get('access-control-allow-origin'), null, 'not for other sites')
  })

  test('leaves the colons of a selector as they are, which MDN insists on', async () => {
    const asked = play(() => new Response(null, { status: 404 }))
    await get('/mdn/docs/Web/CSS/Reference/Selectors/%3A%3Abefore')
    assert.deepEqual(asked, ['https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/::before/index.json'])
  })

  test('searches', async () => {
    const asked = play(() => Response.json({ documents: Array.from({ length: 10 }, (_, i) => ({ mdn_url: `/en-US/docs/Web/CSS/${i}`, title: `T${i}`, summary: 'long' })) }))
    const found = await (await get('/mdn/search?q=a%26size%3D50')).json()
    assert.equal(found.length, 8)
    assert.deepEqual(found[0], { slug: 'Web/CSS/0', title: 'T0' })
    assert.equal(new URL(asked[0]).searchParams.get('q'), 'a&size=50')
  })

  test('puts browser support in few words', async () => {
    const support = { chrome: [{ version_added: '84' }, { version_added: '66', version_removed: '84' }], edge: { version_added: false }, firefox: { version_added: '63', partial_implementation: true }, safari: { version_added: '1', version_removed: '9' }, chrome_android: { version_added: '9', flags: [{}] } }
    play(() => Response.json({ data: { __compat: { support, status: { deprecated: false, experimental: true } }, grid: { __compat: { description: 'In <code>grid</code>', support } } } }))
    const { features } = await (await get('/mdn/support/css.properties.gap')).json()
    assert.deepEqual(features, [
      { name: 'gap', note: 'Experimental', versions: ['84', 'No', '63*', 'No', 'Flag', '?'] },
      { name: 'In <code>grid</code>', note: '', versions: ['84', 'No', '63*', 'No', 'Flag', '?'] },
    ])
  })

  test('asks MDN for nothing else', async () => {
    const asked = play(() => Response.json({}))
    for (const path of ['/mdn', '/mdn/', '/mdn/docs/', '/mdn/search', '/mdn/search?q=%20', '/mdn/docs/..%2f..%2fapi', '/mdn/docs/a%3Fb', '/mdn/docs/a%23b', '/mdn/docs/a%5C..%5Cb', '/mdn/docs/a//b', '/mdn/docs/%252e%252e/b', '/mdn/docs/%', '/mdn/support/a%2Fb', '/mdn/other/x', '/index.html']) assert.equal((await get(path)).status, 404, path)
    assert.equal((await get('/mdn/docs/a', { method: 'POST' })).status, 405)
    assert.deepEqual(asked, [])
  })

  test('tells a page that is not there from an MDN that is not', async () => {
    play(() => new Response(null, { status: 404 }))
    assert.equal((await get('/mdn/docs/a')).status, 404)
    play(() => new Response(null, { status: 500 }))
    assert.equal((await get('/mdn/docs/a')).status, 502)
    play(() => { throw new TypeError('network') })
    assert.equal((await get('/mdn/docs/a')).status, 502)
  })
})

const GAP = 'Web/CSS/Reference/Properties/gap'
const PAGES = {
  [GAP]: { title: 'gap', kind: 'CSS shorthand property', since: '2017-10-17', limited: false, parts: [
    { id: '', title: '', sub: false, html: '<p>The <a href="/en-US/docs/Web/CSS">CSS</a> gaps. <a href="#more">More</a> <a href="https://example.com/">Away</a> <a href="javascript:alert(1)">Bad</a></p>' },
    { id: 'try_it', title: 'Try it', sub: false, html: '<interactive-example name="CSS Demo: gap"></interactive-example><pre class="brush: css interactive-example-choice">gap: 0;</pre><pre class="brush: css interactive-example-choice">gap: 1em;</pre><pre class="brush: html interactive-example">&lt;div id="example-element">&lt;i>One&lt;/i>&lt;/div></pre><pre class="brush: css interactive-example">#example-element { display: grid }</pre>' },
    { id: 'css', title: 'With <code>flex</code>', sub: true, html: '<div class="code-example"><div class="example-header"><span class="language-name">css</span></div><pre class="brush: css live-sample---flex">p { color: rgb(1, 2, 3) }</pre></div><pre class="brush: html hidden live-sample---flex">&lt;p>Sample&lt;/p>&lt;script>document.title = "ran"&lt;/script></pre><iframe title="Flex sample" height="150" data-live-id="flex"></iframe><script>window.bad = 1</script><img src="x" onerror="window.bad = 1" alt="A picture"><p onclick="window.bad = 1" style="position: fixed">Plain</p>' },
    { id: 'browser_compatibility', title: 'Browser compatibility', sub: false, support: 'css.properties.gap' },
    { id: 'more', title: 'See also', sub: false, html: `<p>${'Long. '.repeat(900)}</p><ul><li><a href="/en-US/docs/Web/CSS/row-gap"><code>row-gap</code></a></li></ul>` },
  ] },
  'Web/CSS/row-gap': { title: 'row-gap', kind: 'CSS property', since: '', limited: true, parts: [{ id: '', title: '', sub: false, html: '<p>Between rows.</p>' }] },
}
const panel = (page) => page.getByRole('region', { name: 'MDN' })
const name = (page) => panel(page).getByRole('heading', { level: 2 })

describe('in the app', () => {
  const { scenario } = createScenarios()

  /** Plays the server. `state.down`: it does not answer. */
  const mdn = async (page) => {
    const state = { down: false, asked: [] }
    await page.route('**/mdn/**', (route) => {
      const { pathname, searchParams } = new URL(route.request().url())
      const path = decodeURIComponent(pathname.slice(5))
      state.asked.push(path)
      if (state.down) return route.abort()
      if (path === 'search') {
        const q = searchParams.get('q')
        return route.fulfill({ json: Object.entries(PAGES).filter(([, p]) => p.title.includes(q)).map(([slug, p]) => ({ slug, title: `${p.title} CSS property` })) })
      }
      if (path.startsWith('support/')) return route.fulfill({ json: { features: [{ name: 'gap', note: '', versions: ['84', '84', '63*', '14.1', '84', '14.5'] }] } })
      const slug = path.slice(5)
      return PAGES[slug] ? route.fulfill({ json: { slug, ...PAGES[slug] } }) : route.fulfill({ status: 404 })
    })
    return state
  }
  /** Opens the page about the word at `|`. */
  const lookUp = async (page, code = 'p { ga|p: 1px }') => {
    await editor(page, 'CSS').fill(code.replace('|', ''))
    await editor(page, 'CSS').evaluate((e, at) => e.setSelectionRange(at, at), code.indexOf('|'))
    await search(page)
    await dots(page).getByRole('option').first().waitFor()
    await page.keyboard.press('Enter')
    await panel(page).waitFor()
    await settled(page)
  }
  const focused = (page) => page.evaluate(() => document.activeElement.ariaLabel ?? document.activeElement.textContent)

  scenario('the word at the caret is two keys away, and the caret stays in the code', async (page) => {
    await mdn(page)
    await lookUp(page)
    await panel(page).getByText('In all main browsers since October 2017').waitFor()
    assert.equal(await name(page).textContent(), 'gap')
    await said(page, 'gap, on MDN')
    assert.equal(await focused(page), 'CSS code')
    await page.keyboard.type('X')
    assert.equal(await editor(page, 'CSS').inputValue(), 'p { gaXp: 1px }')
    await panel(page).getByRole('columnheader', { name: 'Firefox', exact: true }).waitFor()
    assert.deepEqual(await panel(page).getByRole('row').nth(1).getByRole('cell').allTextContents(), ['84', '84', '63*', '14.1', '84', '14.5'])
    await panel(page).getByText('* Only in part').waitFor()
  })

  scenario('the logo also knows the word, though it takes the focus', async (page) => {
    await mdn(page)
    // What follows the caret is there a second after the start.
    await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => r.name.includes('/palette-')))
    await editor(page, 'CSS').fill('p { gap')
    await editor(page, 'CSS').press('Escape')
    await openDots(page)
    await dots(page).getByRole('group', { name: 'At the caret' }).getByRole('option', { name: 'gap' }).click()
    await name(page).getByText('gap').waitFor()
    await search(page)
    assert.equal(await dots(page).getByRole('group', { name: 'Commands' }).getByText('gap').count(), 0, 'not one of the recent commands')
    await page.keyboard.press('Escape')
  })

  scenario('the search finds pages after dots and commands, or only pages with ?', async (page) => {
    const state = await mdn(page)
    await search(page, 'gap')
    await dots(page).getByRole('group', { name: 'MDN' }).getByRole('option').nth(1).waitFor()
    await accessible(page, 'search')
    await page.keyboard.press('Control+a')
    await page.keyboard.type('?')
    await dots(page).getByText('Type what to look up on MDN').waitFor()
    await page.keyboard.type('row')
    // Before there is an answer: it opens once that is there.
    await page.keyboard.press('Enter')
    await name(page).getByText('row-gap').waitFor()
    await panel(page).getByText('Not in all main browsers').waitFor()

    await search(page)
    await page.keyboard.press('Control+a')
    await page.keyboard.type('>')
    state.asked.length = 0 // The search that was kept may have been sent again.
    await page.keyboard.type('format')
    await dots(page).getByRole('option', { name: 'Format code' }).waitFor()
    await page.waitForTimeout(400)
    assert.deepEqual(state.asked, [], 'commands are not sent to MDN')
    await page.keyboard.press('Control+a')
    await page.keyboard.type('?zzz')
    await dots(page).getByText('No page of MDN matches “zzz”').waitFor()
    state.down = true
    await page.keyboard.type('z')
    await dots(page).getByText('Not searched: MDN does not answer').waitFor()
  })

  scenario('links open in the panel, Back returns to the same place, and Close to the code', async (page) => {
    await mdn(page)
    await lookUp(page)
    const content = panel(page).getByRole('group', { name: 'Page', exact: true })
    await panel(page).getByRole('link', { name: 'More' }).click()
    const top = await content.evaluate((e) => e.scrollTop)
    assert.ok(top > 200, 'to the place in the page')
    await panel(page).getByRole('link', { name: 'row-gap' }).click()
    await name(page).getByText('row-gap').waitFor()
    await panel(page).getByText('Between rows.').waitFor()
    assert.equal(await focused(page), 'Page')
    const left = await page.evaluate(() => history.length)
    await press(page, 'Back')
    await panel(page).getByText('See also').waitFor()
    assert.ok(await content.evaluate((e) => e.scrollTop) > 200)
    assert.equal(await page.evaluate(() => history.length), left, 'the history of the tab is for dots')
    assert.equal(await focused(page), 'Back')
    await page.keyboard.press('Escape')
    await panel(page).waitFor({ state: 'detached' })
    assert.equal(await focused(page), 'CSS code')
    assert.equal(await page.getByRole('separator').count(), 1)
  }, { viewport: { width: 1280, height: 800 } })

  scenario('nothing in a page runs or gets out of its place', async (page) => {
    await mdn(page)
    await lookUp(page)
    await panel(page).getByText('Plain').waitFor()
    assert.equal(await page.evaluate(() => window.bad), undefined)
    assert.equal(await page.locator('#mdn [onclick], #mdn [onerror], #mdn .page script, #mdn p[style]').count(), 0)
    assert.equal(await panel(page).getByText('Bad').evaluate((e) => e.tagName), 'SPAN')
    assert.deepEqual(await panel(page).locator('iframe').evaluateAll((all) => all.map((e) => e.sandbox.contains('allow-same-origin'))), [false, false])
    // Its heading has the id `css`, which our editor has too.
    assert.equal(await page.locator('#css').count(), 1)
    assert.equal(await panel(page).getByRole('link', { name: 'Away' }).getAttribute('target'), '_blank')
  })

  scenario('examples run, and values can be tried', async (page) => {
    await mdn(page)
    await lookUp(page)
    const gap = () => panel(page).frameLocator('iframe[title=Example]').locator('#example-element').evaluate((e) => getComputedStyle(e).rowGap)
    assert.equal(await gap(), '0px')
    await panel(page).getByRole('button', { name: 'gap: 1em;' }).click()
    assert.equal(await panel(page).getByRole('button', { name: 'gap: 1em;' }).getAttribute('aria-pressed'), 'true')
    assert.equal(await gap(), '16px')
    const sample = panel(page).frameLocator('iframe[title="Flex sample"]').locator('p')
    await panel(page).locator('iframe[title="Flex sample"]').scrollIntoViewIfNeeded()
    assert.deepEqual(await sample.evaluate((e) => [getComputedStyle(e).color, document.title]), ['rgb(1, 2, 3)', 'ran'])
    assert.equal(await panel(page).getByText('<p>Sample</p>').count(), 0, 'hidden code stays hidden')
  })

  scenario('without an answer it says why, and tries again', async (page) => {
    const state = await mdn(page)
    state.down = true
    await lookUp(page)
    await panel(page).getByText('Not loaded: MDN does not answer').waitFor()
    await accessible(page, 'not loaded')
    state.down = false
    await press(page, 'Try again')
    await panel(page).getByText('See also').waitFor()
    await lookUp(page, 'p { col|or: red }')
    await panel(page).getByText('MDN has no page about color').waitFor()
  })

  for (const [where, viewport] of [['in a wide window', { width: 1600, height: 900 }], ['side by side', { width: 900, height: 700 }], ['on a phone', { width: 390, height: 844 }]]) {
    scenario(`${where}: in the place of the result, until that is asked for`, async (page) => {
      await mdn(page)
      const before = await page.locator('.preview').boundingBox()
      await lookUp(page)
      const now = await panel(page).boundingBox()
      for (const side of ['x', 'y', 'width']) assert.ok(Math.abs(now[side] - before[side]) <= 1, `${side}: ${now[side]}, not ${before[side]}`)
      assert.equal(await page.locator('.preview').evaluate((e) => getComputedStyle(e).visibility), 'hidden')
      assert.ok(await editor(page, 'HTML').isVisible())
      assert.equal(await page.getByRole('separator').count(), 1)
      await page.getByRole('separator').click()
      await settled(page)
      await panel(page).waitFor({ state: 'detached' })
      await result(page).locator('body').waitFor({ state: 'attached' })
      assert.equal(await page.locator('.preview').evaluate((e) => getComputedStyle(e).visibility), 'visible')
    }, { viewport })
  }

  scenario('from the result alone, the code comes back beside it', async (page) => {
    await mdn(page)
    await page.getByRole('separator').click()
    await settled(page)
    await search(page, '?row')
    await dots(page).getByRole('option').first().waitFor()
    await page.keyboard.press('Enter')
    await name(page).getByText('row-gap').waitFor()
    await settled(page)
    assert.ok(await editor(page, 'HTML').isVisible())
  }, { viewport: { width: 1280, height: 800 } })

  scenario('a skip link leads there', async (page) => {
    await mdn(page)
    await lookUp(page)
    await panel(page).getByText('See also').waitFor()
    await page.getByRole('button', { name: 'Skip to MDN' }).focus()
    await accessible(page, 'skip link')
    await page.keyboard.press('Enter')
    assert.equal(await focused(page), 'Page')
    await page.keyboard.press('Escape')
    await panel(page).waitFor({ state: 'detached' })
    assert.equal(await page.getByRole('button', { name: 'Skip to MDN' }).count(), 0)
  })
})
