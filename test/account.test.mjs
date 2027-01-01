// The account on AT Protocol: signing in, switching dots between In your browser and Public, syncing public dots
// and their replay history, and links to them. The servers are played by `fakeServers`.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { accessible, catchCopies, completing, createScenarios, dots, editor, makeDot, newDot, openDots, press, remove, result, run, said, saved, tile } from './harness.mjs'

const source = readFileSync('apps/dotsixteen/src/core/site.ts', 'utf8')
const COLLECTION = /COLLECTION = '(.*)'/.exec(source)[1]
const FERN = `did:plc:${'fern'.padEnd(24, 'a')}`
const ROBIN = `did:plc:${'robin'.padEnd(24, 'a')}`
const PDS = 'https://pds.example'
const HANDLES = { 'fern.example': FERN, 'robin.example': ROBIN }

/** Accounts and their records. Everything else on the network fails, so that no test asks a real server. */
async function fakeServers(context, { deny = false, records = new Map() } = {}) {
  const state = { online: true, expired: false }
  const writes = []
  const asked = []
  let user = ''
  let version = records.size * 100
  const uri = ({ repo, collection, rkey }) => `at://${repo}/${collection}/${rkey}`
  const put = (input, value = input.record) => {
    const record = { uri: uri(input), cid: `cid${++version}`, value }
    records.set(record.uri, record)
    return record
  }
  const refuse = (error, message = error) => ({ status: 400, json: { error, message } })
  const answers = {
    'com.atproto.identity.resolveHandle': (q) => (HANDLES[q.handle] ? { json: { did: HANDLES[q.handle] } } : refuse('InvalidRequest')),
    'com.atproto.repo.getRecord': (q) => (records.has(uri(q)) ? { json: records.get(uri(q)) } : refuse('RecordNotFound')),
    'com.atproto.repo.listRecords': (q) => {
      const all = [...records.values()].filter((r) => r.uri.startsWith(`at://${q.repo}/${q.collection}/`))
      const at = Number(q.cursor ?? 0)
      return { json: { records: all.slice(at, at + 2), ...(all.length > at + 2 && { cursor: String(at + 2) }) } } // Small pages.
    },
    'com.atproto.repo.putRecord': (input) => (input.swapRecord === (records.get(uri(input))?.cid ?? null) ? { json: put(input) } : refuse('InvalidSwap')),
    'com.atproto.repo.deleteRecord': (input) => (records.delete(uri(input)), { json: {} }),
    '/.well-known/oauth-protected-resource': () => ({ json: { resource: PDS, authorization_servers: [PDS] } }),
    '/.well-known/oauth-authorization-server': () => ({ json: {
      issuer: PDS, authorization_endpoint: `${PDS}/authorize`, token_endpoint: `${PDS}/token`, revocation_endpoint: `${PDS}/revoke`,
      pushed_authorization_request_endpoint: `${PDS}/par`, client_id_metadata_document_supported: true, response_types_supported: ['code'],
    } }),
    '/par': (input) => (asked.push(input), user = HANDLES[input.login_hint], { status: 201, json: { request_uri: 'urn:x', expires_in: 60 } }),
    '/authorize': () => {
      const { state, redirect_uri } = asked.at(-1)
      const to = `${redirect_uri}#${new URLSearchParams({ iss: PDS, state, ...(deny ? { error: 'access_denied' } : { code: 'once' }) })}`
      return { contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(to)})</script>` }
    },
    '/token': () => ({ json: { access_token: `token ${user}`, refresh_token: 'again', token_type: 'DPoP', expires_in: 3600, scope: asked.at(-1).scope, sub: user } }),
    '/revoke': () => ({ json: {} }),
  }
  await context.route((url) => url.protocol === 'https:', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (!state.online) return route.abort()
    const headers = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' }
    if (url.host === 'plc.directory') {
      const id = decodeURIComponent(url.pathname.slice(1))
      const handle = Object.keys(HANDLES).find((h) => HANDLES[h] === id)
      return route.fulfill({ headers, json: { id, alsoKnownAs: [`at://${handle}`], service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: PDS }] } })
    }
    const answer = answers[url.pathname.replace('/xrpc/', '')]
    if (!answer) return route.abort()
    const body = request.postData()
    const input = !body ? Object.fromEntries(url.searchParams) : body[0] === '{' ? JSON.parse(body) : Object.fromEntries(new URLSearchParams(body))
    if (request.method() === 'POST' && url.pathname.includes('repo.')) {
      if (state.hold) await state.hold
      if (state.broken) return route.fulfill({ headers, status: 500, json: { error: 'InternalServerError', message: 'Out of order' } })
      if (state.expired) return route.fulfill({ headers, status: 401, json: { error: 'invalid_token' } })
      writes.push(url.pathname.split('.').at(-1))
    }
    return route.fulfill({ headers, ...answer(input) })
  })
  return { records, asked, put, state, writes, only: () => (assert.equal(records.size, 1), [...records.values()][0]) }
}

const dialog = (page, name = 'Log in with AT Protocol') => page.getByRole('dialog', { name })
const news = (page, text) => page.locator('#account').getByRole('status').getByText(text).waitFor()
/** Signs in from the menu, and waits until sync settles. */
const signIn = async (page, handle = 'fern.example') => {
  await openDots(page)
  await press(page, 'Log in with AT Protocol')
  await page.getByLabel('Your handle').fill(handle)
  await page.keyboard.press('Enter')
  await synced(page, handle)
  await page.keyboard.press('Escape')
  await dots(page).waitFor({ state: 'hidden' })
  await catchCopies(page) // Signing in has loaded the page again.
}
/** Switches the current dot to Public via the share dialog rocker and waits for the record to be pushed. */
const makePublic = async (page, records) => {
  const before = records ? records.size : 0
  await press(page, 'Copy link')
  await page.getByRole('dialog', { name: /Link copied!/ }).getByRole('button', { name: 'Public' }).click()
  await page.waitForFunction(() => {
    const id = history.state?.id
    const src = id && localStorage.getItem(`at:${id}`)
    return location.hash.startsWith('#at=') && !!src && !!JSON.parse(src).cid
  })
  if (records) await until(() => records.size > before, 'published record')
  await page.keyboard.press('Escape')
}
/** The dots are open, and have come in. */
const synced = async (page, handle = 'fern.example') => {
  await dots(page).getByRole('button', { name: `@${handle}` }).waitFor()
  await page.waitForFunction(() => !document.querySelector('.sync').textContent)
}
const logOut = async (page) => {
  await openDots(page)
  await dots(page).locator('.login').click()
  await press(page, 'Log out')
}
const until = async (check, what) => {
  for (let i = 0; i < 100; i++, await new Promise((r) => setTimeout(r, 100))) if (await check()) return
  assert.fail(`Not in time: ${what}`)
}
const copied = (page) => page.evaluate(() => window.copied)
const htmlOf = ({ value }) => value.files.find((f) => f.name === 'index.html')?.contents
const recordOf = (files, title = 'Theirs', time = '2026-12-24T00:00:00.000Z') => ({ $type: COLLECTION, title, files: Object.entries(files).map(([name, contents]) => ({ name, contents })), createdAt: time, updatedAt: time })
const titled = (records, title) => [...records.values()].filter((r) => r.value.title === title)
/** Not before the first second: then a page starts to sync by itself. */
const again = async (page) => {
  await page.reload()
  await openDots(page)
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((e) => e.name.includes('listRecords')))
  await synced(page)
}

test('the lexicon and the metadata for login belong to the app', () => {
  const lexicon = JSON.parse(readFileSync('lexicons/dot.json', 'utf8'))
  assert.equal(lexicon.id, COLLECTION)
  const site = process.env.VITE_SITE || /SITE = '(.*)'/.exec(source)[1]
  const metadata = JSON.parse(readFileSync('dist/client-metadata.json', 'utf8'))
  assert.equal(metadata.client_id, `${site}/client-metadata.json`)
  assert.equal(metadata.client_uri, site)
  assert.deepEqual(metadata.redirect_uris, [`${site}/`])
  assert.equal(metadata.scope, `atproto repo:${COLLECTION}`, 'dots, and nothing else in the account')
})

describe('the account', { concurrency: 4 }, () => {
  const { scenario, srv, stranger } = createScenarios()
  /** Opens a dot in an account, as from a link. */
  const visit = async (page, link) => {
    await page.goto('about:blank')
    await page.goto(link.startsWith('http') ? link : `${srv.url}/#at=${link}`)
    await result(page).locator('body').waitFor({ state: 'attached' })
  }
  /** Another browser, with the same servers. */
  const device = async (records) => {
    const context = await stranger()
    const servers = await fakeServers(context, { records })
    const page = await context.newPage()
    await page.goto(srv.url)
    return { page, servers, close: () => context.close() }
  }

  scenario('signing in leaves browser dots local, and switching one to Public syncs it and its edits', async (page, context) => {
    const { asked, records, writes } = await fakeServers(context)
    await makeDot(page, 'First', '<p>1</p>')
    await newDot(page)
    await makeDot(page, 'Second', '<p>2</p>')
    await openDots(page)
    await press(page, 'Log in with AT Protocol')
    await dialog(page).getByText('Dots stay in this browser until you switch one to Public').waitFor()
    await accessible(page, 'login')
    assert.equal(asked.length, 0, 'nothing is sent before')
    await press(page, 'Close')
    await signIn(page, '@fern.example'.slice(1))
    assert.equal(asked[0].scope, `atproto repo:${COLLECTION}`)
    assert.doesNotMatch(page.url(), /code=/)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>', 'back at the same dot')
    assert.equal(records.size, 0, 'existing local dots stay in this browser')
    assert.equal(await page.locator('.public-lamp').isHidden(), true, 'bar stays quiet for local dots')

    // Switch Second to Public via the share dialog rocker.
    await press(page, 'Copy link')
    await page.getByText('Includes your 1 earlier step (including deleted text).').waitFor()
    await accessible(page, 'share dialog with rocker')
    await page.getByRole('dialog', { name: 'Link copied!' }).getByRole('button', { name: 'Public' }).click()
    await until(() => records.size === 1, 'published')
    assert.match(page.url(), new RegExp(`^${srv.url}/#at=${FERN}/[\\w-]+$`), 'address bar switches to #at=')
    assert.equal(await page.locator('.public-lamp').isVisible(), true, 'top-right public lamp lights up')
    await page.keyboard.press('Escape')

    // Palette shows Public · lines only on public rows.
    await openDots(page)
    await tile(page, 'Second').getByText(/Public/).waitFor()
    assert.equal(await tile(page, 'First').getByText(/Public/).count(), 0)
    await page.keyboard.press('Escape')

    const [before] = titled(records, 'Second')
    const count = writes.length
    const start = Date.now()
    for (const text of ['<p>3</p>', '<p>4</p>', '<p>5</p>']) {
      await editor(page, 'HTML').fill(text)
      await page.waitForTimeout(350)
    }
    await until(() => htmlOf(titled(records, 'Second')[0]) === '<p>5</p>', 'the edit')
    assert.ok(Date.now() - start > 4500, 'after a pause')
    assert.equal(writes.length, count + 1, 'one write for several saves')
    const [after] = titled(records, 'Second')
    assert.equal(after.uri, before.uri)
    assert.equal(after.value.createdAt, before.value.createdAt)
    await again(page)
    assert.equal(writes.length, count + 1, 'nothing is written without a change')
  })

  scenario('flipping Public while logged out invites login and publishes only that dot', async (page, context) => {
    const { records } = await fakeServers(context)
    await makeDot(page, 'Local draft', '<p>stay</p>')
    await newDot(page)
    await makeDot(page, 'To publish', '<p>go</p>')
    await catchCopies(page)
    await press(page, 'Copy link')
    await page.getByRole('dialog', { name: 'Link copied!' }).getByRole('button', { name: 'Public' }).click()
    await dialog(page).getByText('Log in to make this dot public on AT Protocol').waitFor()
    await page.getByLabel('Your handle').fill('fern.example')
    await page.keyboard.press('Enter')
    await synced(page)
    await until(() => records.size === 1, 'only the chosen dot is published')
    assert.deepEqual([...records.values()].map((r) => r.value.title), ['To publish'])
  })

  scenario('switching Public back to In your browser asks in a modal and removes the AT Protocol record', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Synth clock', '<p>tick</p>')
    await makePublic(page)
    await until(() => records.size === 1, 'published')
    assert.match(page.url(), /#at=/)

    // Cancel leaves it Public.
    await press(page, 'Copy link')
    await page.getByRole('dialog', { name: 'Link copied!' }).getByRole('button', { name: 'In your browser' }).click()
    const confirm = page.getByRole('dialog', { name: 'Remove “Synth clock” from AT Protocol?' })
    await confirm.waitFor()
    await confirm.getByText('Its short link will stop working. The dot stays in this browser.').waitFor()
    await accessible(page, 'unpublish modal')
    await confirm.getByRole('button', { name: 'Cancel' }).click()
    await confirm.waitFor({ state: 'hidden' })
    assert.equal(records.size, 1)

    // Remove deletes the record, switches URL back to #dot=, and keeps the dot locally.
    await page.getByRole('dialog', { name: 'Link copied!' }).getByRole('button', { name: 'In your browser' }).click()
    await confirm.getByRole('button', { name: 'Remove' }).click()
    await until(() => records.size === 0, 'removed from AT Protocol')
    assert.match(page.url(), /#dot=1/, 'address bar returns to #dot=')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>tick</p>', 'dot stays in this browser')
  })

  scenario('Copy link gives a short link for a public dot, which shows later edits', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    assert.equal(records.size, 0, 'an empty dot is none')
    await makeDot(page, 'Tree', '<p>one</p>')
    await makePublic(page)
    await press(page, 'Copy link')
    await said(page, 'Link copied!')
    const link = await copied(page)
    assert.match(link, new RegExp(`^${srv.url}/#at=${FERN}/[\\w-]+$`))
    await page.getByText('It always shows the dot as you have it now').waitFor()
    await page.keyboard.press('Escape')
    await editor(page, 'HTML').fill('<p>two</p>')
    await until(() => htmlOf([...records.values()][0]) === '<p>two</p>', 'the edit')
    const other = await device(records)
    await visit(other.page, link)
    await result(other.page).getByText('two').waitFor()
    await other.close()
    // One's own link opens that dot, and no copy.
    await visit(page, link)
    await editor(page, 'HTML').fill('<p>three</p>')
    await until(() => htmlOf([...records.values()][0]) === '<p>three</p>', 'the edit after opening the link')
    assert.equal(records.size, 1)
  })

  const knob = (page, text) => page.waitForFunction((t) => document.querySelector('.knob')?.ariaValueText === t, text)

  scenario('public dots include their history: for one’s other devices to undo, and for others to replay', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await editor(page, 'HTML').fill('<p>2</p>')
    await saved(page)
    await makePublic(page)
    await until(() => [...records.values()][0]?.value.steps, 'the replay goes along with Public')
    const [{ uri, value: { steps } }] = records.values()
    assert.match(steps, /^1[\w-]+$/)
    await newDot(page)
    // Another device has it to undo.
    const other = await device(records)
    await signIn(other.page)
    await openDots(other.page)
    await tile(other.page, 'Oak').click()
    await knob(other.page, '2 of 2 steps')
    await editor(other.page, 'HTML').fill('<p>3</p>')
    await until(() => htmlOf(records.get(uri)) === '<p>3</p>', 'the edit')
    assert.ok(records.get(uri).value.steps, 'public dot keeps sharing its steps')
    await other.close()
    // And so has this one, also of the dot that is open while the newer one comes in.
    await openDots(page)
    await tile(page, 'Oak').click()
    await knob(page, '3 of 3 steps')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>3</p>')
    // Someone else can only replay it.
    const visitor = await device(records)
    await visit(visitor.page, uri.slice(5).replace(`/${COLLECTION}/`, '/'))
    await visitor.page.waitForFunction(() => document.querySelector('.play').ariaDisabled === 'false')
    await knob(visitor.page, '0 of 0 steps')
    await editor(visitor.page, 'HTML').fill('<p>mine</p>')
    await knob(visitor.page, '1 of 1 steps')
    await visitor.close()
  })

  scenario('the open dot gets its history too when a newer one comes in', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await makePublic(page)
    await until(() => [...records.values()][0]?.value.steps, 'the replay')
    const other = await device(records)
    await signIn(other.page)
    await openDots(other.page)
    await tile(other.page, 'Oak').click()
    await knob(other.page, '1 of 1 steps')
    await editor(other.page, 'HTML').fill('<p>2</p>')
    await until(() => htmlOf([...records.values()][0]) === '<p>2</p>', 'the edit')
    await other.close()
    await page.reload()
    await result(page).getByText('2').waitFor()
    await knob(page, '2 of 2 steps')
  })

  scenario('a second device shows public dots (not local ones), and each takes in what the other did', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await makePublic(page)
    await newDot(page)
    await makeDot(page, 'Elm', '<p>1</p>')
    await makePublic(page)
    await newDot(page)
    await makeDot(page, 'Fir', '<p>1</p>')
    await makePublic(page)
    await newDot(page)
    await makeDot(page, 'LocalOnly', '<p>stay</p>')
    const other = await device(records)
    await signIn(other.page)
    await openDots(other.page)
    for (const title of ['Oak', 'Elm', 'Fir']) await tile(other.page, title).waitFor()
    assert.equal(await tile(other.page, 'LocalOnly').count(), 0, 'browser-only dots do not sync')
    // Deleted and edited there.
    await remove(other.page, 'Oak').click()
    await tile(other.page, 'Fir').click()
    await other.page.waitForFunction(() => document.querySelector('.title').value === 'Fir')
    await editor(other.page, 'HTML').fill('<p>there</p>')
    await until(() => records.size === 2 && htmlOf(titled(records, 'Fir')[0]) === '<p>there</p>', 'both')
    await other.close()
    // The open dot is replaced too.
    await openDots(page)
    await tile(page, 'Fir').click()
    await result(page).getByText('there').waitFor()
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>there</p>')
    await openDots(page)
    await tile(page, 'Elm').waitFor()
    assert.equal(await tile(page, 'Oak').count(), 0, 'deleted here too')
    assert.equal(records.size, 2)
  })

  for (const [name, time, wins] of [['newer', Date.now() + 60_000, 'there'], ['older', Date.UTC(2020, 0), 'here']])
    scenario(`edited in both places, and ${name} there: the newer one wins, the other stays as a local copy`, async (page, context) => {
      const { put, records, state } = await fakeServers(context)
      await signIn(page)
      await makeDot(page, 'Tree', '<p>1</p>')
      await makePublic(page, records)
      const [{ uri }] = records.values()
      state.online = false
      await editor(page, 'HTML').fill('<p>here</p>')
      await page.waitForTimeout(450)
      const record = recordOf({ 'index.html': '<p>there</p>' }, 'Tree', new Date(time).toISOString())
      put({ repo: FERN, collection: COLLECTION, rkey: uri.split('/').at(-1) }, record)
      state.online = true
      await page.reload()
      await until(() => htmlOf(records.get(uri)) === `<p>${wins}</p>`, 'winner synced')
      assert.equal(records.size, 1, 'conflict copy stays in this browser')
      await result(page).getByText(wins).waitFor()
      assert.equal(await editor(page, 'HTML').inputValue(), `<p>${wins}</p>`)
      await openDots(page)
      await tile(page, 'Tree (older)').waitFor()
      await page.keyboard.press('Escape')
    })

  scenario('dots with the same name are different dots', async (page, context) => {
    const { put, records } = await fakeServers(context)
    put({ repo: FERN, collection: COLLECTION, rkey: 'k1' }, recordOf({ 'index.html': '<p>there</p>' }, 'Tree'))
    await signIn(page)
    await makeDot(page, 'Tree', '<p>here</p>')
    await makePublic(page)
    assert.deepEqual([...records.values()].map(htmlOf).sort(), ['<p>here</p>', '<p>there</p>'])
    await openDots(page)
    assert.equal(await tile(page, 'Tree').count(), 2)
  })

  scenario('deleting a public dot can be undone, before and after the account knows', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await makePublic(page)
    await newDot(page)
    await openDots(page)
    await remove(page, 'Oak').click()
    await page.getByRole('button', { name: 'Undo deleting Oak' }).click()
    await remove(page, 'Oak').click()
    await until(() => records.size === 0, 'deleted')
    await page.getByRole('button', { name: 'Undo deleting Oak' }).click()
    await until(() => records.size === 1, 'back')
    await again(page)
    assert.equal(await tile(page, 'Oak').count(), 1)
  })

  scenario('without a connection all goes on, and is made up for', async (page, context) => {
    const { records, state } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await makePublic(page, records)
    state.online = false
    await editor(page, 'HTML').fill('<p>2</p>')
    await page.locator('.status').getByText('Not synced: The server cannot be reached').waitFor({ timeout: 10_000 })
    await press(page, 'Copy link')
    await said(page, 'Link copied!')
    await page.keyboard.press('Escape')
    state.online = true
    await page.evaluate(() => dispatchEvent(new Event('online')))
    await until(() => htmlOf([...records.values()][0]) === '<p>2</p>', 'the edit')
    await page.locator('.status').waitFor({ state: 'hidden' })
  })

  scenario('an account that has moved to another server needs a new login, and its dots stay', async (page, context) => {
    await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await makePublic(page)
    const moved = (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { id: FERN, alsoKnownAs: ['at://fern.example'], service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: 'https://new.example' }] } })
    await context.route('https://plc.directory/**', moved)
    await context.route('**/xrpc/com.atproto.repo.listRecords?*', (route) => route.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*' }, json: { error: 'InvalidRequest', message: 'Could not find repo' } }))
    await page.evaluate(() => dispatchEvent(new Event('online')))
    await page.locator('.status').getByText('Not synced: Your account has moved to another server. Log in again').waitFor()
    await openDots(page)
    await dots(page).getByRole('button', { name: 'Log in' }).waitFor()
    assert.equal(await tile(page, 'Oak').count(), 1)
  })

  scenario('says what the server of the account says', async (page, context) => {
    await fakeServers(context)
    await signIn(page)
    await context.route('**/xrpc/com.atproto.repo.listRecords?*', (route) => route.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*' }, json: { error: 'InvalidRequest', message: 'Could not find repo' } }))
    await page.evaluate(() => dispatchEvent(new Event('online')))
    await page.locator('.status').getByText('Not synced: Could not find repo').waitFor()
  })

  scenario('being offline is no problem to report, and is made up for', async (page, context) => {
    const { records, state } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await makePublic(page)
    await editor(page, 'HTML').focus()
    await completing(editor(page, 'HTML')) // Without the service worker, nothing more loads from here on.
    state.online = false
    await context.setOffline(true)
    await editor(page, 'HTML').fill('<p>2</p>')
    await openDots(page)
    await dots(page).locator('.sync').getByText('Not synced: You are offline.').waitFor({ timeout: 10_000 })
    assert.equal(await page.locator('.status').isHidden(), true)
    state.online = true
    await context.setOffline(false) // The browser tells the page.
    await until(() => htmlOf([...records.values()][0]) === '<p>2</p>', 'the edit')
    await page.waitForFunction(() => !document.querySelector('.sync').textContent)
  })

  scenario('logging out removes public dots from this browser and keeps browser-only dots', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await makePublic(page)
    await newDot(page)
    await makeDot(page, 'LocalDraft', '<p>local</p>')
    await openDots(page)
    await dots(page).locator('.login').click()
    await dialog(page, 'Your account').getByText('@fern.example').waitFor()
    await dialog(page, 'Your account').getByText('1 browser-only dot stays here').waitFor()
    await accessible(page, 'account')
    await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Log out' }).click()])
    await openDots(page)
    await tile(page, 'LocalDraft').waitFor()
    assert.equal(await tile(page, 'Oak').count(), 0, 'public dot left this browser')
    await page.keyboard.press('Escape')
    // Signing into another account keeps LocalDraft local unless explicitly published.
    await signIn(page, 'robin.example')
    assert.deepEqual([...records.values()].map((r) => [r.value.title, r.uri.includes(ROBIN)]), [['Oak', false]])
  })

  scenario('a login that ends by itself keeps the dots', async (page, context) => {
    const { records, state } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await makePublic(page)
    state.expired = true
    await editor(page, 'HTML').fill('<p>2</p>')
    await page.locator('.status').getByText('Your login has ended').waitFor({ timeout: 10_000 })
    state.expired = false
    await signIn(page)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>')
    await until(() => htmlOf([...records.values()][0]) === '<p>2</p>', 'synced after re-login')
    assert.equal(records.size, 1)
  })

  scenario('the Public switch moves at once, and goes back if the server refuses', async (page, context) => {
    const { records, state } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Oak', '<p>1</p>')
    await press(page, 'Copy link')
    const share = page.locator('dialog.more')
    const isPublic = (on) => share.locator(`.seg[data-public="${on}"]`).waitFor()
    const hold = () => {
      let go
      state.hold = new Promise((resolve) => (go = resolve))
      return () => (state.hold = undefined, go())
    }
    const error = share.locator('.seg-error')

    let go = hold()
    state.broken = true
    await share.getByRole('button', { name: 'Public' }).click()
    await share.getByText('Making it public…').waitFor()
    await isPublic(true)
    go()
    await error.getByText('Not public: Out of order').waitFor()
    await isPublic(false)
    assert.equal(records.size, 0)
    assert.equal(await page.locator('.public-lamp').isHidden(), true)
    assert.ok(!page.url().includes('#at='))

    state.broken = false
    await share.getByRole('button', { name: 'Public' }).click()
    await share.getByText('Public on AT Protocol (@fern.example)').waitFor()
    assert.equal(await error.isHidden(), true)
    assert.equal(records.size, 1)

    go = hold()
    state.broken = true
    await share.getByRole('button', { name: 'In your browser' }).click()
    await page.getByRole('button', { name: 'Remove', exact: true }).click()
    await share.getByText('Removing it from AT Protocol…').waitFor()
    await isPublic(false)
    go()
    await error.getByText('Still public: Out of order').waitFor()
    await isPublic(true)
    assert.ok(page.url().includes('#at='))
    state.broken = false
    await page.waitForTimeout(6000) // Nothing is left that deletes it later.
    assert.equal(records.size, 1)
  })

  scenario('a dot that is too large for AT Protocol stays in this browser', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Large', 'x'.repeat(1_000_001))
    await press(page, 'Copy link')
    await page.getByRole('dialog', { name: /Link copied!|Too long for a link/ }).getByRole('button', { name: 'Public' }).click()
    await page.keyboard.press('Escape')
    await page.locator('.status').getByText('too large for AT Protocol').waitFor()
    assert.equal(records.size, 0)
    assert.equal(await page.locator('.public-lamp').isHidden(), true)
  })

  scenario('a dot of someone else opens with its code, and editing creates a local copy until made Public', async (page, context) => {
    const { put, records } = await fakeServers(context)
    const theirs = put({ repo: ROBIN, collection: COLLECTION, rkey: 'k1' }, { ...recordOf({ 'index.html': '<p>theirs</p>', 'style.css': 'p { color: rgb(1, 2, 3) }', 'README.md': '# Hi', 'other.txt': 'x' }), later: 1 })
    await signIn(page)
    await visit(page, `${ROBIN}/k1`)
    const p = result(page).getByText('theirs')
    await p.waitFor()
    assert.equal(await p.evaluate((e) => getComputedStyle(e).color), 'rgb(1, 2, 3)')
    assert.equal(await page.locator('[aria-label="README.md code"]').inputValue(), '# Hi')
    const url = page.url()
    await catchCopies(page)
    await press(page, 'Copy link')
    await said(page, 'Link copied!')
    assert.equal(await copied(page), url)
    assert.equal(page.url(), url)
    await page.keyboard.press('Escape')
    await page.getByLabel('Dot title').fill('Mine')
    await page.getByText('Your copy').waitFor()
    await saved(page)
    assert.equal(records.size, 1, 'editing someone else’s dot stays in this browser')
    await makePublic(page)
    await until(() => records.size === 2, 'published copy')
    const [mine] = titled(records, 'Mine')
    assert.ok(mine.uri.includes(FERN))
    assert.deepEqual(mine.value.forkedFrom, { uri: theirs.uri, cid: theirs.cid })
    assert.equal(records.get(theirs.uri).cid, theirs.cid)
  })

  scenario('a fork starts in this browser and keeps forkedFrom when made Public', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    await makeDot(page, 'Tree', '<p>1</p>')
    await makePublic(page, records)
    const [first] = records.values()
    await run(page, 'fork')
    await said(page, 'Forked')
    assert.equal(records.size, 1, 'fork starts in this browser')
    assert.equal(await page.locator('.public-lamp').isHidden(), true)
    await makePublic(page)
    await until(() => records.size === 2, 'the fork')
    const [, second] = records.values()
    assert.equal(second.value.title, 'Tree 2')
    assert.deepEqual(second.value.forkedFrom, { uri: first.uri, cid: first.cid })
    assert.equal(records.get(first.uri).cid, first.cid)
  })

  scenario('records of other apps are left alone', async (page, context) => {
    const { put, records } = await fakeServers(context)
    const odd = put({ repo: FERN, collection: COLLECTION, rkey: 'odd' }, { $type: COLLECTION, title: 'Odd', files: 'none' })
    await signIn(page)
    await makeDot(page, 'Tree', '<p>1</p>')
    await makePublic(page)
    await again(page)
    assert.equal(records.get(odd.uri).cid, odd.cid)
    assert.equal(await tile(page, 'Odd').count(), 0)
    assert.equal(records.size, 2)
  })

  scenario('an empty dot is not saved locally, but can be made Public on AT Protocol', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    await editor(page, 'HTML').fill('   \n ')
    await page.waitForTimeout(500)
    await openDots(page)
    assert.equal(await dots(page).locator('.dots .tile').count(), 0, 'not saved locally while empty')
    await page.keyboard.press('Escape')
    await makePublic(page, records)
    assert.equal(records.size, 1, 'persisted once made Public on AT Protocol')
    await openDots(page)
    assert.equal(await dots(page).locator('.dots .tile').count(), 1, 'listed now that it is Public')
  })

  scenario('signing in can fail, and the dot is still there', async (page, context) => {
    const { asked, records } = await fakeServers(context, { deny: true })
    await makeDot(page, 'Tree', '<p>1</p>')
    await openDots(page)
    await press(page, 'Log in with AT Protocol')
    const field = page.getByLabel('Your handle')
    await field.fill('fern')
    await page.keyboard.press('Enter')
    await news(page, 'Enter your whole handle')
    assert.equal(await page.getByLabel('Your handle').getAttribute('aria-invalid'), 'true')
    await field.fill('nobody.example')
    await page.keyboard.press('Enter')
    await news(page, 'There is no account with this handle')
    assert.equal(await field.inputValue(), 'nobody.example', 'to be corrected')
    assert.equal(asked.length, 0)
    await field.fill('fern.example')
    await page.keyboard.press('Enter')
    await news(page, 'You did not log in')
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>1</p>')
    // The next edits are saved into the link, and not the address that led back here.
    await press(page, 'Close')
    await editor(page, 'HTML').fill('<p>2</p>')
    await saved(page)
    assert.equal(records.size, 0)
  })

  scenario('links to what is gone, is no dot, or is no link', async (page, context) => {
    const { put } = await fakeServers(context)
    put({ repo: ROBIN, collection: COLLECTION, rkey: 'odd' }, { ...recordOf({}), files: [{ name: 'index.html', contents: 1 }] })
    put({ repo: ROBIN, collection: COLLECTION, rkey: 'huge' }, recordOf({ 'index.html': 'x'.repeat(2_000_001) }))
    for (const link of [`${ROBIN}/gone`, `${ROBIN}/odd`, `${ROBIN}/huge`, 'did:web:127.0.0.1:1/x', 'x', `${ROBIN}/a/../b`]) {
      await visit(page, link)
      await page.getByText('This dot cannot be loaded now, so here is a new one').waitFor()
    }
  })
})
