// The packed steps of a dot, see docs/STEPS.md. Runs in Chromium.
//   Same:    whatever the edits, unpacking gives back every step. Also half an emoji, and undone steps.
//   Damaged: a link that was cut off, or belongs to another text, is refused, and soon.
//   Old:     steps that were packed before can still be read.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import * as fc from 'fast-check'
import { chromium } from 'playwright'
import { ahead, bundle, check } from './fuzz.mjs'

const FIELDS = ['html', 'css', 'js', 'md']

let browser, page
before(async () => {
  const { js } = await bundle('Steps', `export * from '/packages/dot/src/steps.ts'`)
  browser = await chromium.launch()
  page = await browser.newPage()
  await page.addScriptTag({ content: js })
})
after(() => browser?.close())

const word = fc.constantFrom('const ', 'color', ': red;\n', '<p>', '</p>', '()', '\n  ', ' ', '  \n', '12', '.5rem', 'é', '😀', '\ud83d', '\ude00', '\0', '\uffff', '\r', '\u00a0', 'x'.repeat(70))
const text = fc.array(word, { maxLength: 12 }).map((words) => words.join(''))
/** `at` and `del`: of what there is. Mostly it goes on where the last one ended. */
const edit = fc.record({
  field: fc.oneof({ weight: 6, arbitrary: fc.constant(2) }, fc.nat(3)),
  at: fc.option(fc.nat(1000), { freq: 3 }),
  del: fc.oneof({ weight: 3, arbitrary: fc.constant(0) }, fc.nat(6), fc.nat(1000)),
  ins: fc.oneof({ weight: 3, arbitrary: word }, text, fc.constant('')),
  joined: fc.boolean(),
})
const session = fc.record({ start: fc.array(text, { minLength: 4, maxLength: 4 }), edits: fc.array(edit, { maxLength: 60 }), undone: fc.nat(10) })

/** Makes the edits, and what history.steps() would give for them. */
function play({ start, edits, undone }) {
  const texts = Object.fromEntries(FIELDS.map((f, i) => [f, start[i]]))
  const caret = { html: 0, css: 0, js: 0, md: 0 }
  const steps = []
  const states = [{ ...texts }]
  for (const { field: f, at, del: length, ins, joined } of edits) {
    const field = FIELDS[f]
    const old = texts[field]
    const from = at === null ? caret[field] : at % (old.length + 1)
    const del = old.slice(from, from + length)
    if (!del && !ins) continue
    texts[field] = old.slice(0, from) + ins + old.slice(from + del.length)
    caret[field] = from + ins.length
    steps.push({ field, at: from, del, ins, time: 0, open: false, joined })
    states.push({ ...texts })
  }
  const at = Math.max(0, steps.length - undone)
  return { done: steps.slice(0, at), undone: steps.slice(at), texts: states[at] }
}

test('unpacking gives back every step, and refuses what is cut off or of another text', async (t) => {
  const input = fc.record({ session: session.map(play), cut: fc.nat(), other: fc.nat(3) })
  const answer = await ahead(page, 400, input, ({ session, cut, other }) => {
    const { encodeSteps, decodeSteps } = window.Steps
    const refuses = (steps, texts) => {
      try {
        decodeSteps({ steps, texts })
        return false
      } catch {
        return true
      }
    }
    const { texts } = session
    const steps = encodeSteps(session)
    const field = Object.keys(texts)[other]
    return {
      // As text: half an emoji does not get through to here in one piece.
      got: JSON.stringify(decodeSteps({ steps, texts })),
      should: JSON.stringify({ done: session.done, undone: session.undone, texts }),
      cut: steps.length < 6 || refuses(steps.slice(0, 1 + cut % (steps.length - 4)), texts),
      other: refuses(steps, { ...texts, [field]: `${texts[field]}!` }),
    }
  })
  let missed = 0
  await check(t, 400, fc.asyncProperty(input, async (input) => {
    const { got, should, cut, other } = await answer(input)
    assert.equal(got, should)
    missed += !cut + !other
  }))
  // The check has 16 bits, so one in 65,536 gets through.
  assert.ok(missed < 2, `${missed} wrong ones were not refused`)
})

test('a damaged link ends soon, with an error or with steps that fit', async (t) => {
  const input = fc.record({ session: session.map(play), noise: fc.uint8Array({ maxLength: 200 }), at: fc.nat() })
  await check(t, 200, fc.asyncProperty(input, async (input) => {
    const { took, count } = await page.evaluate(({ session: { texts, ...session }, noise, at }) => {
      const good = window.Steps.encodeSteps({ ...session, texts })
      const bad = Uint8Array.from(Object.values(noise)).toBase64({ alphabet: 'base64url', omitPadding: true })
      const start = performance.now()
      let count = 0
      for (const steps of [`1${bad}`, good.slice(0, 1 + at % good.length) + bad, `2${bad}`, '', bad]) {
        try {
          const { done, undone } = window.Steps.decodeSteps({ steps, texts })
          count = Math.max(count, done.length, undone.length)
        } catch {}
      }
      return { took: performance.now() - start, count }
    }, { ...input, noise: [...input.noise] })
    assert.ok(count <= 10_000)
    assert.ok(took < 5000, `took ${took} ms`)
  }))
})

test('long sessions keep their last steps, and typing takes about a bit for a word', async () => {
  const [last, count, length] = await page.evaluate(() => {
    const word = 'word '
    const done = Array.from({ length: 12_000 }, (_, i) => ({ field: 'js', at: i * 5, del: '', ins: word, time: 0, open: false }))
    const texts = { html: '', css: '', js: word.repeat(12_000), md: '' }
    const steps = window.Steps.encodeSteps({ done, undone: [], texts })
    const back = window.Steps.decodeSteps({ steps, texts }).done
    return [back.at(-1).at, back.length, steps.length]
  })
  assert.equal(last, 11_999 * 5)
  assert.equal(count, 10_000)
  assert.ok(length < 10_000 / 6, `${length} characters`)
})

test('steps that do not lead to the text are not packed', async () => {
  const message = await page.evaluate(() => {
    try {
      window.Steps.encodeSteps({ done: [{ field: 'js', at: 0, del: '', ins: 'a' }], undone: [], texts: { js: 'b' } })
    } catch (error) {
      return error.message
    }
  })
  assert.match(message, /do not lead to this text/)
})

// Links with these are out there. If this fails, the model has changed: give it a new VERSION, and keep the old one for reading.
test('steps packed earlier can still be read', async () => {
  const old = '1FzXfehMHyKSGOfo_AIA0riXQaM6civ1evpeDTzk-NvGThgw'
  const texts = { html: '<p>Hi there</p>\n', css: 'p { color: teal; margin: 12px }', js: 'let n = 1 // 😀', md: '' }
  const done = [
    ['html', 0, '', '<p>'], ['html', 3, '', '</p>\n'], ['html', 3, '', 'Hi '], ['html', 6, '', 'teh'], ['html', 7, 'eh', ''], ['html', 7, '', 'here'],
    ['css', 0, '', 'p { color: red; margin: 8px }'], ['css', 11, 'red', 'teal'], ['css', 25, '8', '12'],
    ['js', 0, '', 'let n = 1 // 😎'], ['js', 14, '\ude0e', '\ude00'],
  ]
  const undone = [['js', 8, '1', '2'], ['js', 9, '', '\n']]
  const [steps, same] = await page.evaluate(([old, done, undone, texts]) => {
    const edits = (list) => list.map(([field, at, del, ins]) => ({ field, at, del, ins, time: 0, open: false, joined: false }))
    const steps = { done: edits(done), undone: edits(undone), texts }
    const read = (text) => { try { return JSON.stringify(window.Steps.decodeSteps({ steps: text, texts })) } catch (error) { return String(error) } }
    return [window.Steps.encodeSteps(steps), read(old) === JSON.stringify(steps)]
  }, [old, done, undone, texts])
  assert.ok(same, `the steps are now packed as ${steps}`)
  assert.equal(steps, old)
})
