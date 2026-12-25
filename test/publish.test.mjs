// Publishing to AT Protocol, and opening what is published. The servers are played by `fakeServers`: they
// answer as real ones do, but do not check signatures. Tried by hand against a real one, @atproto/dev-env, too.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { accessible, catchCopies, createScenarios, editor, makeDot, press, result, run, said, saved, tapDivider } from './harness.mjs'

const source = readFileSync('apps/dotsixteen/src/core/site.ts', 'utf8')
const COLLECTION = /COLLECTION = '(.*)'/.exec(source)[1]
const FERN = `did:plc:${'fern'.padEnd(24, 'a')}`
const ROBIN = `did:plc:${'robin'.padEnd(24, 'a')}`
const PDS = 'https://pds.example'
const HANDLES = { 'fern.example': FERN, 'robin.example': ROBIN }

/** Accounts and their records. Everything else on the network fails, so that no test asks a real server. */
async function fakeServers(context, { deny = false } = {}) {
  const records = new Map()
  const asked = []
  let user = ''
  let version = 0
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
    'com.atproto.repo.createRecord': (input) => ({ json: put({ ...input, rkey: `key${++version}` }) }),
    'com.atproto.repo.putRecord': (input) => (records.get(uri(input))?.cid === input.swapRecord ? { json: put(input) } : refuse('InvalidSwap')),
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
    return route.fulfill({ headers, ...answer(input) })
  })
  return { records, asked, put, only: () => (assert.equal(records.size, 1), [...records.values()][0]) }
}

const dialog = (page) => page.getByRole('dialog', { name: 'Publish' })
const news = (page, text) => dialog(page).getByRole('status').getByText(text).waitFor()
const openPublish = async (page) => {
  await run(page, 'publish')
  await dialog(page).waitFor()
}
const signIn = async (page, handle = 'fern.example') => {
  await page.getByLabel('Your handle').fill(handle)
  await page.keyboard.press('Enter')
  await dialog(page).getByText(`@${handle.replace(/^@/, '')}`).waitFor()
  await catchCopies(page) // Signing in has loaded the page again.
}
const copied = (page) => page.evaluate(() => window.copied)
const recordOf = (files, title = 'Theirs') => ({ $type: COLLECTION, title, files: Object.entries(files).map(([name, contents]) => ({ name, contents })), createdAt: '2026-12-24T00:00:00.000Z' })

test('the lexicon and the metadata for login belong to the app', () => {
  const lexicon = JSON.parse(readFileSync('lexicons/dot.json', 'utf8'))
  assert.equal(lexicon.id, COLLECTION)
  const site = /SITE = '(.*)'/.exec(source)[1]
  const metadata = JSON.parse(readFileSync('dist/client-metadata.json', 'utf8'))
  assert.equal(metadata.client_id, `${site}/client-metadata.json`)
  assert.deepEqual(metadata.redirect_uris, [`${site}/`])
  assert.equal(metadata.scope, `atproto repo:${COLLECTION}`, 'dots, and nothing else in the account')
})

describe('publishing', { concurrency: 4 }, () => {
  const { scenario, srv } = createScenarios()
  /** Opens a published dot, as from a link. */
  const visit = async (page, link) => {
    await page.goto('about:blank')
    await page.goto(link.startsWith('http') ? link : `${srv.url}/#at=${link}`)
    await result(page).locator('body').waitFor({ state: 'attached' })
  }

  scenario('sign in, publish, update, take down, sign out', async (page, context) => {
    const { asked, only, records } = await fakeServers(context)
    await editor(page, 'JS').fill('document.body.append("ran")')
    await makeDot(page, 'Brave otter', '<p>one</p>')
    await openPublish(page)
    assert.equal(asked.length, 0, 'nothing is sent before')
    await signIn(page, '@fern.example')
    assert.equal(asked[0].scope, `atproto repo:${COLLECTION}`)
    assert.doesNotMatch(page.url(), /code=/)
    assert.equal(await editor(page, 'HTML').inputValue(), '<p>one</p>', 'back at the same dot')
    assert.equal(records.size, 0, 'signing in does not publish')

    await press(page, 'Publish and copy link')
    await news(page, 'Published. The link is copied.')
    const { uri, value } = only()
    assert.deepEqual(value.files, [{ name: 'index.html', contents: '<p>one</p>' }, { name: 'script.js', contents: 'document.body.append("ran")' }], 'without the empty ones')
    assert.equal(value.title, 'Brave otter')
    assert.equal(value.forkedFrom, undefined)
    const link = `${srv.url}/#at=${FERN}/${uri.split('/').at(-1)}`
    assert.equal(await copied(page), link)
    assert.equal(await page.getByLabel('Link to the published dot').inputValue(), link)
    await accessible(page, 'published')
    await press(page, 'Close')

    await editor(page, 'HTML').fill('<p>two</p>')
    await saved(page)
    assert.equal(only().value.files[0].contents, '<p>one</p>', 'edits stay here')
    await openPublish(page)
    await press(page, 'Update and copy link')
    await news(page, 'Updated')
    assert.equal(only().uri, uri, 'the same link')
    assert.equal(only().value.files[0].contents, '<p>two</p>')
    assert.equal(only().value.createdAt, value.createdAt)

    await press(page, 'Take down')
    await news(page, 'Taken down')
    assert.equal(records.size, 0)
    await press(page, 'Sign out')
    await news(page, 'Signed out')
    await page.getByLabel('Your handle').waitFor()
    assert.ok(await page.getByLabel('Your handle').evaluate((e) => e === document.activeElement), 'the focus stays in the dialog')
  })

  scenario('a published dot opens on its result, and its short link stays until it is edited', async (page, context) => {
    const { put } = await fakeServers(context)
    put({ repo: ROBIN, collection: COLLECTION, rkey: 'k1' }, { ...recordOf({ 'index.html': '<p>theirs</p>', 'style.css': 'p { color: rgb(1, 2, 3) }', 'README.md': '# Hi', 'other.txt': 'x' }), later: 1 })
    await visit(page, `${ROBIN}/k1`)
    const p = result(page).getByText('theirs')
    await p.waitFor()
    assert.equal(await p.evaluate((e) => getComputedStyle(e).color), 'rgb(1, 2, 3)')
    await page.getByText('From a link').waitFor()
    assert.equal(await page.locator('[aria-label="README.md code"]').inputValue(), '# Hi') // Behind the result.
    const url = page.url()
    await catchCopies(page)
    await tapDivider(page)
    await press(page, 'Copy link')
    await said(page, 'Link copied')
    assert.equal(await copied(page), url)
    assert.equal(page.url(), url)
    await page.getByLabel('Dot title').fill('Mine')
    await page.getByText('Your copy').waitFor()
    await saved(page)
    await page.reload()
    await result(page).getByText('theirs').waitFor()
    assert.equal(await page.getByLabel('Dot title').inputValue(), 'Mine')
  })

  scenario('a dot made from someone else’s says so, and leaves theirs alone', async (page, context) => {
    const { put, records } = await fakeServers(context)
    const theirs = put({ repo: ROBIN, collection: COLLECTION, rkey: 'k1' }, recordOf({ 'index.html': '<p>theirs</p>' }))
    await visit(page, `${ROBIN}/k1`)
    await openPublish(page)
    await signIn(page)
    await press(page, 'Publish and copy link')
    await news(page, 'Published')
    const mine = [...records.values()].find((r) => r.uri.includes(FERN))
    assert.deepEqual(mine.value.forkedFrom, { uri: theirs.uri, cid: theirs.cid })
    // Updating keeps that.
    await press(page, 'Update and copy link')
    await news(page, 'Updated')
    assert.deepEqual(records.get(mine.uri).value.forkedFrom, { uri: theirs.uri, cid: theirs.cid })
    assert.equal(records.size, 2)
    assert.equal(records.get(theirs.uri).cid, theirs.cid)
  })

  scenario('a fork is published as a dot of its own', async (page, context) => {
    const { only, records } = await fakeServers(context)
    await makeDot(page, 'Tree', '<p>1</p>')
    await openPublish(page)
    await signIn(page)
    await press(page, 'Publish and copy link')
    await news(page, 'Published')
    const first = only()
    await press(page, 'Close')
    await run(page, 'fork')
    await said(page, 'Forked')
    await saved(page)
    await page.reload()
    await result(page).getByText('1').waitFor()
    await openPublish(page)
    await press(page, 'Publish and copy link')
    await news(page, 'Published')
    assert.equal(records.size, 2)
    const [, second] = records.values()
    assert.equal(second.value.title, await page.getByLabel('Dot title').inputValue())
    assert.notEqual(second.value.title, 'Tree')
    assert.deepEqual(second.value.forkedFrom, { uri: first.uri, cid: first.cid })
  })

  scenario('what was changed elsewhere is not overwritten', async (page, context) => {
    const { only, put } = await fakeServers(context)
    await makeDot(page, 'Tree', '<p>1</p>')
    await openPublish(page)
    await signIn(page)
    await press(page, 'Publish and copy link')
    await news(page, 'Published')
    put({ repo: FERN, collection: COLLECTION, rkey: only().uri.split('/').at(-1) }, recordOf({}, 'Elsewhere'))
    await press(page, 'Update and copy link')
    await news(page, 'changed from somewhere else')
    assert.equal(only().value.title, 'Elsewhere')
  })

  scenario('signing in can fail, and the dot is still there', async (page, context) => {
    const { asked, records } = await fakeServers(context, { deny: true })
    await makeDot(page, 'Tree', '<p>1</p>')
    await openPublish(page)
    const field = page.getByLabel('Your handle')
    await field.fill('fern')
    await page.keyboard.press('Enter')
    await news(page, 'Enter your whole handle')
    await field.fill('nobody.example')
    await page.keyboard.press('Enter')
    await news(page, 'There is no account with this handle')
    assert.equal(await field.inputValue(), 'nobody.example', 'to be corrected')
    assert.equal(asked.length, 0)
    await field.fill('fern.example')
    await page.keyboard.press('Enter')
    await news(page, 'You did not sign in')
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
