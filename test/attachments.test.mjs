// Tests JPEG and SVG file attachments: upload, smart page-wide drop, peer sections (E1),
// Insert into HTML, drag into HTML, Remove + Undo (Delete A), link round-trip, and limits.
import assert from 'node:assert/strict'
import { describe } from 'node:test'
import { accessible, createScenarios, editor, result, said } from './harness.mjs'

const SVG_SIGN = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="32" viewBox="0 0 48 32"><rect width="48" height="32" fill="#ffb81c"/><circle cx="24" cy="16" r="10" fill="#1b4fd6"/></svg>`

/** Drops a synthetic file onto the window (Pattern 1: smart page-wide drop). */
async function dropFile(page, { name, type, bytes }) {
  await page.evaluate(({ name, type, bytes }) => {
    const file = new File([new Uint8Array(bytes)], name, { type })
    const dt = new DataTransfer()
    dt.items.add(file)
    window.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }))
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
  }, { name, type, bytes: [...bytes] })
}

/** Creates a valid JPEG of the given dimensions using OffscreenCanvas in the browser. */
async function makeJpeg(page, width, height) {
  return page.evaluate(async ({ width, height }) => {
    const c = new OffscreenCanvas(width, height)
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#2b6cb0'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#ff5a1f'
    ctx.fillRect(10, 10, width - 20, height - 20)
    const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 })
    return [...new Uint8Array(await blob.arrayBuffer())]
  }, { width, height })
}

describe('attachments', { concurrency: 2 }, () => {
  const { scenario } = createScenarios()

  scenario('attaches SVG via page-wide drop, inserts into HTML, renders in preview, survives reload, and removes with Undo', async (page) => {
    await dropFile(page, { name: 'sign.svg', type: 'image/svg+xml', bytes: Buffer.from(SVG_SIGN) })
    const fileSec = page.locator('section.file-sec', { hasText: 'sign.svg' })
    await fileSec.waitFor()

    // Thumbnail is an <img> (never inline SVG).
    assert.equal(await fileSec.locator('svg').count(), 0)
    assert.equal(await fileSec.locator('img.file-thumb').count(), 1)

    // Click text-only Insert link -> inserts <img src="sign.svg" alt=""> into HTML with caret inside alt="".
    await fileSec.getByRole('button', { name: 'Insert sign.svg into HTML' }).click()
    const html = editor(page, 'HTML')
    assert.equal(await html.inputValue(), '<img src="sign.svg" alt="">')
    assert.equal(await html.evaluate((el) => el.selectionStart), '<img src="sign.svg" alt="'.length)

    // Live preview resolves the relative src="sign.svg" and paints a non-zero image, with a readable #sign.svg fragment on blob URLs.
    const img = result(page).locator('img')
    await img.waitFor()
    await page.waitForTimeout(250)
    const box = await img.boundingBox()
    assert.ok(box && box.width >= 40 && box.height >= 24, `expected rendered SVG dimensions, got ${JSON.stringify(box)}`)
    const resolvedSrc = await img.getAttribute('src')
    assert.ok(resolvedSrc && (resolvedSrc.endsWith('#sign.svg') || resolvedSrc.startsWith('data:image/svg+xml')), `unexpected src: ${resolvedSrc}`)

    // Wait for v2 link save and verify reload preserves the attached file and rendered image.
    await page.waitForFunction(() => location.hash.includes('dot=2'))
    await accessible(page, 'with attached SVG')

    await page.reload()
    await page.locator('section.file-sec', { hasText: 'sign.svg' }).waitFor()
    const reloadedBox = await result(page).locator('img').boundingBox()
    assert.ok(reloadedBox && reloadedBox.width >= 40, 'attached SVG renders after reload')

    // Delete A: instant Remove + Ctrl/⌘ Z Undo restores the file.
    await page.locator('section.file-sec', { hasText: 'sign.svg' }).getByRole('button', { name: 'Remove sign.svg' }).click()
    await page.locator('section.file-sec').waitFor({ state: 'detached' })
    await said(page, 'Removed sign.svg')
    // With the keyboard, nothing is left to fade out.
    const mod1 = process.platform === 'darwin' ? 'Meta' : 'Control'
    await page.keyboard.press(`${mod1}+z`)
    await page.locator('section.file-sec').getByRole('button', { name: 'Remove sign.svg' }).press('Enter')
    assert.equal(await page.locator('section.file-sec').count(), 0)

    const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
    await page.keyboard.press(`${mod}+z`)
    await page.locator('section.file-sec', { hasText: 'sign.svg' }).waitFor()
    await said(page, 'Undone: Removed sign.svg')
  })

  scenario('dragging an attached file onto the HTML editor inserts an <img> tag', async (page) => {
    await dropFile(page, { name: 'isar.svg', type: 'image/svg+xml', bytes: Buffer.from(SVG_SIGN) })
    await page.locator('section.file-sec', { hasText: 'isar.svg' }).waitFor()

    await page.evaluate(() => {
      const area = document.querySelector('#html textarea')
      const dt = new DataTransfer()
      dt.setData('application/x-dot16-file', 'isar.svg')
      area.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }))
      area.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
    })
    assert.equal(await editor(page, 'HTML').inputValue(), '<img src="isar.svg" alt="">')
  })

  scenario('resizes oversized JPEGs on upload and enforces the 5-file cap', async (page) => {
    // 2400x1600 JPEG should be downscaled to <= 1600px on upload.
    const bigJpeg = await makeJpeg(page, 2400, 1600)
    await dropFile(page, { name: 'big-photo.jpg', type: 'image/jpeg', bytes: bigJpeg })
    const row = page.locator('section.file-sec', { hasText: 'big-photo.jpg' })
    await row.waitFor()
    await row.getByRole('button', { name: 'Insert big-photo.jpg into HTML' }).click()
    await page.waitForTimeout(300)
    const naturalWidth = await result(page).locator('img').evaluate((im) => im.naturalWidth)
    assert.ok(naturalWidth > 0 && naturalWidth <= 1600, `expected resized width <= 1600, got ${naturalWidth}`)

    // Attach 4 more SVGs (total 5) and verify a 6th is rejected.
    for (let i = 2; i <= 5; i++) {
      await dropFile(page, { name: `pic-${i}.svg`, type: 'image/svg+xml', bytes: Buffer.from(SVG_SIGN) })
      await page.locator('section.file-sec', { hasText: `pic-${i}.svg` }).waitFor()
    }
    assert.equal(await page.locator('section.file-sec').count(), 5)
    await dropFile(page, { name: 'pic-6.svg', type: 'image/svg+xml', bytes: Buffer.from(SVG_SIGN) })
    await said(page, 'max 5 files')
    assert.equal(await page.locator('section.file-sec').count(), 5)
  })
})
