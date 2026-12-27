// The account on AT Protocol: signing in, keeping the dots there and here the same, and links to them. The servers are played by `fakeServers`: they
// answer as real ones do, but do not check signatures. Tried by hand against a real one, @atproto/dev-env, too.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { accessible, catchCopies, completing, createScenarios, dots, editor, makeDot, newDot, openDots, press, remove, result, run, said, saved, tapDivider, tile } from './harness.mjs'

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
      if (state.expired) return route.fulfill({ headers, status: 401, json: { error: 'invalid_token' } })
      writes.push(url.pathname.split('.').at(-1))
    }
    return route.fulfill({ headers, ...answer(input) })
  })
  return { records, asked, put, state, writes, only: () => (assert.equal(records.size, 1), [...records.values()][0]) }
}

const dialog = (page, name = 'Log in with AT Protocol') => page.getByRole('dialog', { name })
const news = (page, text) => page.locator('#account').getByRole('status').getByText(text).waitFor()
/** Signs in from the menu, and waits until all is in the account. */
const signIn = async (page, handle = 'fern.example', share = false) => {
  await openDots(page)
  await press(page, 'Log in with AT Protocol')
  if (share) await page.getByLabel('Share replays of all dots').check()
  await page.getByLabel('Your handle').fill(handle)
  await page.keyboard.press('Enter')
  await synced(page, handle)
  await page.keyboard.press('Escape')
  await dots(page).waitFor({ state: 'hidden' })
  await catchCopies(page) // Signing in has loaded the page again.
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
  const site = /SITE = '(.*)'/.exec(source)[1]
  const metadata = JSON.parse(readFileSync('dist/client-metadata.json', 'utf8'))
  assert.equal(metadata.client_id, `${site}/client-metadata.json`)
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

  scenario('signing in puts all dots into the account, and edits follow', async (page, context) => {
    const { asked, records, writes } = await fakeServers(context)
    await makeDot(page, 'First', '<p>1</p>')
    await newDot(page)
    await makeDot(page, 'Second', '<p>2</p>')
    await openDots(page)
    await press(page, 'Log in with AT Protocol')
    await dialog(page).getByText('All your dots become public, also the 2 in this browser').waitFor()
    await accessible(page, 'login')
    assert.equal(asked.length, 0, 'nothing is sent before')
    await press(page, 'Close')
    await signIn(page, '@fern.example'.slice(1))
    await openDots(page)
    await dots(page).getByText('Public, in your account').waitFor()
    await page.keyboard.press('Escape')
    assert.equal(asked[0].scope, `atproto repo:${COLLECTION}`)
    assert.doesNotMatch(page.url(), /code=/)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>', 'back at the same dot')
    assert.deepEqual([...records.values()].map((r) => [r.value.title, htmlOf(r)]).sort(), [['First', '<p>1</p>'], ['Second', '<p>2</p>']])

    const [before] = titled(records, 'Second')
    const count = writes.length
    const start = Date.now()
    for (const text of ['<p>3</p>', '<p>4</p>', '<p>5</p>']) {
      await editor(page, 'HTML').fill(text)
      await saved(page)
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

  scenario('Copy link gives a short link, which shows later edits', async (page, context) => {
    const { records } = await fakeServers(context)
    await signIn(page)
    assert.equal(records.size, 0, 'an empty dot is none')
    await makeDot(page, 'Tree', '<p>one</p>')
    await press(page, 'Copy link')
    await said(page, 'Link copied')
    const link = await copied(page)
    assert.match(link, new RegExp(`^${srv.url}/#at=${FERN}/[\\w-]+$`))
    await page.getByText('always as you have it now').waitFor()
    await page.getByRole('img', { name: 'QR code of the link' }).waitFor()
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

  scenario('the history is in the account: for one’s other devices to undo, and for others to replay', async (page, context) => {
    const { records } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await editor(page, 'HTML').fill('<p>2</p>')
    await saved(page)
    await signIn(page)
    const [{ uri, value: { steps } }] = records.values()
    assert.equal(steps, undefined, 'not unless asked for')
    await run(page, 'share replay')
    await until(() => records.get(uri).value.steps, 'the replay, without an edit')
    assert.match(records.get(uri).value.steps, /^1[\w-]+$/)
    await newDot(page)
    // Another device has it to undo.
    const other = await device(records)
    await signIn(other.page)
    await openDots(other.page)
    await tile(other.page, 'Oak').click()
    await knob(other.page, '2 of 2 steps')
    await editor(other.page, 'HTML').fill('<p>3</p>')
    await until(() => htmlOf(records.get(uri)) === '<p>3</p>', 'the edit')
    assert.ok(records.get(uri).value.steps, 'it knows from the record that the replay is shared')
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
    await tapDivider(visitor.page)
    await editor(visitor.page, 'HTML').fill('<p>mine</p>')
    await knob(visitor.page, '1 of 1 steps')
    await visitor.close()
  })

  scenario('the open dot gets its history too when a newer one comes in', async (page, context) => {
    const { records } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await signIn(page)
    await run(page, 'share replay')
    await until(() => [...records.values()][0].value.steps, 'the replay')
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

  const replays = (records) => Object.fromEntries([...records.values()].map(({ value }) => [value.title, 'steps' in value]))
  const openAccount = async (page) => {
    await openDots(page)
    await dots(page).locator('.login').click()
  }
  const allDots = (page) => page.getByLabel('Share replays of all dots')

  scenario('at the login there is one choice for all dots, off at first, and what links have does not count', async (page, context) => {
    const { records } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await run(page, 'share replay')
    await openDots(page)
    await press(page, 'Log in with AT Protocol')
    await dialog(page).getByText('Everyone can then watch how you made your dots').waitFor()
    await dialog(page).getByText('you can still share the replay of a single dot').waitFor()
    assert.equal(await allDots(page).isChecked(), false)
    await press(page, 'Close')
    await signIn(page)
    assert.deepEqual(replays(records), { Oak: false }, 'a link goes to a few, a record to everyone')
    await run(page, 'share replay')
    await until(() => replays(records).Oak, 'a single one still can')
    await newDot(page)
    await makeDot(page, 'Elm', '<p>1</p>')
    await until(() => titled(records, 'Elm').length, 'the second')
    assert.deepEqual(replays(records), { Oak: true, Elm: false })
  })

  scenario('replays of all dots can be shared, except single ones, and all can be taken out again', async (page, context) => {
    const { records, writes } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await newDot(page)
    await makeDot(page, 'Elm', '<p>1</p>')
    await signIn(page, undefined, true)
    assert.deepEqual(replays(records), { Oak: true, Elm: true })
    const all = () => [...records.values()].map(({ value }) => ({ ...value, steps: undefined }))
    const before = all()
    await run(page, 'stop sharing')
    await until(() => !replays(records).Elm, 'one without')
    await again(page)
    assert.deepEqual(replays(records), { Oak: true, Elm: false }, 'it stays so')
    await page.keyboard.press('Escape')
    // One that this browser does not have, as when there are too many.
    await page.evaluate(() => {
      const { id } = JSON.parse(localStorage.dots).find((d) => d.title === 'Oak')
      localStorage.dots = JSON.stringify(JSON.parse(localStorage.dots).filter((d) => d.id !== id))
      for (const key of ['dot', 'undo', 'at']) localStorage.removeItem(`${key}:${id}`)
    })
    await openAccount(page)
    assert.equal(await allDots(page).isChecked(), true)
    await accessible(page, 'account')
    await allDots(page).uncheck()
    await news(page, 'All replays are taken out of your account')
    await press(page, 'Close')
    await until(() => !Object.values(replays(records)).includes(true), 'none')
    assert.deepEqual(all(), before, 'nothing else has changed')
    await until(() => page.evaluate(() => !JSON.parse(localStorage.replays).waiting), 'done')
    const count = writes.length
    await again(page)
    assert.equal(writes.length, count, 'its own change is not taken for one of another device')
    await page.keyboard.press('Escape')
    await openAccount(page)
    await allDots(page).check()
    await news(page, 'The replays of all dots are shared')
    await until(() => replays(records).Elm, 'on again')
  })

  scenario('the replay of a dot goes in and out of the account with its switch, on all devices', async (page, context) => {
    const { records, writes } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await signIn(page)
    const [key] = records.keys()
    const value = () => records.get(key).value
    const before = value()
    const other = await device(records)
    await signIn(other.page)
    await press(page, 'Copy link')
    await page.getByText('Stores your 1 step in your AT Protocol account. Everyone can then watch, not only those with the link.').waitFor()
    await page.getByRole('switch').check()
    await until(() => value().steps, 'with')
    await page.waitForFunction(() => window.copied?.includes('#at='))
    assert.deepEqual({ ...value(), steps: undefined }, { ...before, steps: undefined }, 'nothing else has changed')
    await page.keyboard.press('Escape')

    await again(other.page)
    const count = writes.length
    await tile(other.page, 'Oak').click()
    await other.page.waitForFunction(() => document.querySelector('.title')?.value === 'Oak')
    await catchCopies(other.page)
    await press(other.page, 'Copy link')
    const box = other.page.getByRole('switch')
    assert.equal(await box.isChecked(), true, 'it has read that')
    assert.equal(writes.length, count)
    await box.uncheck()
    await until(() => !('steps' in value()), 'without')
    await other.close()
    await again(page)
    await page.keyboard.press('Escape')
    await editor(page, 'HTML').fill('<p>2</p>')
    await until(() => htmlOf(records.get(key)) === '<p>2</p>', 'the edit')
    assert.ok(!('steps' in value()), 'this device does not put it back')
    await openDots(page)
    assert.equal(await dots(page).getByText('(older)').count(), 0)
  })

  scenario('a dot whose replay is still to be taken out does not leave with the login', async (page, context) => {
    const { records, state } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await signIn(page)
    await run(page, 'share replay')
    await until(() => replays(records).Oak, 'shared')
    await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith('at:') && JSON.parse(localStorage[k]).replay))
    state.online = false
    await run(page, 'stop sharing')
    await logOut(page)
    await news(page, 'Logged out')
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.dots).length), 1)
  })

  scenario('a second device shows the same dots, and each takes in what the other did', async (page, context) => {
    const { records } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await newDot(page)
    await makeDot(page, 'Elm', '<p>1</p>')
    await newDot(page)
    await makeDot(page, 'Fir', '<p>1</p>')
    await signIn(page)
    const other = await device(records)
    await signIn(other.page)
    await openDots(other.page)
    for (const title of ['Oak', 'Elm', 'Fir']) await tile(other.page, title).waitFor()
    // Deleted and edited there.
    await remove(other.page, 'Oak').click()
    await tile(other.page, 'Fir').click()
    await other.page.waitForFunction(() => document.querySelector('.title').value === 'Fir')
    await editor(other.page, 'HTML').fill('<p>there</p>')
    await until(() => records.size === 2 && htmlOf(titled(records, 'Fir')[0]) === '<p>there</p>', 'both')
    await other.close()
    // The open dot is replaced too.
    await page.reload()
    await result(page).getByText('there').waitFor()
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>there</p>')
    await openDots(page)
    await tile(page, 'Elm').waitFor()
    assert.equal(await tile(page, 'Oak').count(), 0, 'deleted here too')
    assert.equal(records.size, 2)
  })

  for (const [name, time, wins] of [['newer', Date.now() + 60_000, 'there'], ['older', Date.UTC(2020, 0), 'here']])
    scenario(`edited in both places, and ${name} there: the newer one wins, the other stays as a copy`, async (page, context) => {
      const { put, records, state } = await fakeServers(context)
      await makeDot(page, 'Tree', '<p>1</p>')
      await signIn(page)
      const [{ uri }] = records.values()
      state.online = false
      await editor(page, 'HTML').fill('<p>here</p>')
      await saved(page)
      await new Promise((r) => setTimeout(r, 50))
      const record = recordOf({ 'index.html': '<p>there</p>' }, 'Tree', new Date(time).toISOString())
      put({ repo: FERN, collection: COLLECTION, rkey: uri.split('/').at(-1) }, record)
      state.online = true
      await page.reload()
      await until(() => records.size === 2 && htmlOf(records.get(uri)) === `<p>${wins}</p>`, 'both')
      assert.equal(htmlOf(titled(records, 'Tree (older)')[0]), wins === 'here' ? '<p>there</p>' : '<p>here</p>')
      await result(page).getByText(wins).waitFor()
      assert.equal(await editor(page, 'HTML').inputValue(), `<p>${wins}</p>`)
    })

  scenario('dots with the same name are different dots', async (page, context) => {
    const { put, records } = await fakeServers(context)
    put({ repo: FERN, collection: COLLECTION, rkey: 'k1' }, recordOf({ 'index.html': '<p>there</p>' }, 'Tree'))
    await makeDot(page, 'Tree', '<p>here</p>')
    await signIn(page)
    assert.deepEqual([...records.values()].map(htmlOf).sort(), ['<p>here</p>', '<p>there</p>'])
    await openDots(page)
    assert.equal(await tile(page, 'Tree').count(), 2)
  })

  scenario('deleting can be undone, before and after the account knows', async (page, context) => {
    const { records } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await newDot(page)
    await signIn(page)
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
    await makeDot(page, 'Oak', '<p>1</p>')
    await signIn(page)
    state.online = false
    await editor(page, 'HTML').fill('<p>2</p>')
    await page.locator('.status').getByText('Not synced: The server cannot be reached').waitFor({ timeout: 10_000 })
    await press(page, 'Copy link')
    await said(page, 'Link copied')
    assert.match(await copied(page), /#dot=1/, 'the long link works without the account')
    await page.keyboard.press('Escape')
    state.online = true
    await page.evaluate(() => dispatchEvent(new Event('online')))
    await until(() => htmlOf([...records.values()][0]) === '<p>2</p>', 'the edit')
    await page.locator('.status').waitFor({ state: 'hidden' })
  })

  scenario('being offline is no problem to report, and is made up for', async (page, context) => {
    const { records, state } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await signIn(page)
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

  scenario('logging out takes the dots along, and the next account does not get them', async (page, context) => {
    const { records } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await signIn(page)
    await openDots(page)
    await dots(page).locator('.login').click()
    await dialog(page, 'Your account').getByText('@fern.example').waitFor()
    await accessible(page, 'account')
    await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Log out' }).click()])
    await openDots(page)
    await page.getByText('Dots you edit show up here.').waitFor()
    assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^(dot|at|undo):|^account/.test(k)).length), 0)
    await page.keyboard.press('Escape')
    // Without an account it works as before.
    await makeDot(page, 'Ash', '<p>local</p>')
    await signIn(page, 'robin.example')
    assert.deepEqual([...records.values()].map((r) => [r.value.title, r.uri.includes(ROBIN)]), [['Oak', false], ['Ash', true]])
  })

  scenario('a login that ends by itself keeps the dots', async (page, context) => {
    const { records, state } = await fakeServers(context)
    await makeDot(page, 'Oak', '<p>1</p>')
    await signIn(page)
    state.expired = true
    await editor(page, 'HTML').fill('<p>2</p>')
    await page.locator('.status').getByText('Your login has ended').waitFor({ timeout: 10_000 })
    state.expired = false
    await signIn(page)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>2</p>')
    assert.equal(htmlOf([...records.values()][0]), '<p>2</p>')
    assert.equal(records.size, 1)
  })

  scenario('a dot that is too large stays here, and does not hold up the others', async (page, context) => {
    const { records } = await fakeServers(context)
    await makeDot(page, 'Large', 'x'.repeat(1_000_001))
    await newDot(page)
    await makeDot(page, 'Small', '<p>1</p>')
    await openDots(page)
    await press(page, 'Log in with AT Protocol')
    await page.getByLabel('Your handle').fill('fern.example')
    await page.keyboard.press('Enter')
    await dots(page).getByText('A dot is too large for your account').waitFor()
    assert.deepEqual([...records.values()].map((r) => r.value.title), ['Small'])
    await tile(page, 'Large').waitFor()
  })

  scenario('a dot of someone else opens on its result, and only an edit makes it one’s own', async (page, context) => {
    const { put, records } = await fakeServers(context)
    const theirs = put({ repo: ROBIN, collection: COLLECTION, rkey: 'k1' }, { ...recordOf({ 'index.html': '<p>theirs</p>', 'style.css': 'p { color: rgb(1, 2, 3) }', 'README.md': '# Hi', 'other.txt': 'x' }), later: 1 })
    await signIn(page)
    await visit(page, `${ROBIN}/k1`)
    const p = result(page).getByText('theirs')
    await p.waitFor()
    assert.equal(await p.evaluate((e) => getComputedStyle(e).color), 'rgb(1, 2, 3)')
    await page.getByRole('separator', { name: 'View source' }).waitFor()
    assert.equal(await page.locator('[aria-label="README.md code"]').inputValue(), '# Hi') // Behind the result.
    const url = page.url()
    await catchCopies(page)
    await tapDivider(page)
    await press(page, 'Copy link')
    await said(page, 'Link copied')
    assert.equal(await copied(page), url)
    assert.equal(page.url(), url)
    await page.keyboard.press('Escape')
    await page.getByLabel('Dot title').fill('Mine')
    await page.getByText('Your copy').waitFor()
    await until(() => records.size === 2, 'the copy')
    const [mine] = titled(records, 'Mine')
    assert.ok(mine.uri.includes(FERN))
    assert.deepEqual(mine.value.forkedFrom, { uri: theirs.uri, cid: theirs.cid })
    assert.equal(records.get(theirs.uri).cid, theirs.cid)
  })

  scenario('a fork is a dot of its own, and says what it was made from', async (page, context) => {
    const { records } = await fakeServers(context)
    await makeDot(page, 'Tree', '<p>1</p>')
    await signIn(page)
    const [first] = records.values()
    await run(page, 'fork')
    await said(page, 'Forked')
    await until(() => records.size === 2, 'the fork')
    const [, second] = records.values()
    assert.equal(second.value.title, 'Tree 2')
    assert.deepEqual(second.value.forkedFrom, { uri: first.uri, cid: first.cid })
    assert.equal(records.get(first.uri).cid, first.cid)
  })

  scenario('records of other apps are left alone', async (page, context) => {
    const { put, records } = await fakeServers(context)
    const odd = put({ repo: FERN, collection: COLLECTION, rkey: 'odd' }, { $type: COLLECTION, title: 'Odd', files: 'none' })
    await makeDot(page, 'Tree', '<p>1</p>')
    await signIn(page)
    await again(page)
    assert.equal(records.get(odd.uri).cid, odd.cid)
    assert.equal(await tile(page, 'Odd').count(), 0)
    assert.equal(records.size, 2)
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
