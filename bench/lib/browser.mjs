import { createRequire } from 'node:module'
// Use a project-local or a globally installed Playwright, whichever resolves.
const { chromium } = createRequire(import.meta.url)('playwright')

// A mid-range phone / old laptop on 4G. Regressions that hide on a dev machine show up here.
export const CPU_SLOWDOWN = 4
export const NETWORK = { offline: false, latency: 60, downloadThroughput: (9e6 / 8), uploadThroughput: (1.5e6 / 8) }

export const launch = (options) => chromium.launch(options)

/** A fresh context = cold HTTP cache. */
export async function openPage(browser, { cpu = CPU_SLOWDOWN, network = NETWORK } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  await cdp.send('Network.enable')
  if (network) await cdp.send('Network.emulateNetworkConditions', network)
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
  let bytes = 0
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength })
  return { page, cdp, context, errors, bytes: () => bytes }
}

export async function taskMs(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics')
  return metrics.find((m) => m.name === 'TaskDuration').value * 1000
}

/**
 * Types `text` into the focused element at a human-ish pace. Returns
 * - cost: main-thread ms per keystroke (all work, including what the editor defers)
 * - latency: per keystroke, input event -> frame produced
 */
export async function typeAndMeasure(page, cdp, text, gap = 60, settle = 150) {
  await page.evaluate(() => {
    const lat = (window.__lat = [])
    window.__latOff?.()
    const on = (e) => {
      const t = e.timeStamp
      requestAnimationFrame(() => {
        const c = new MessageChannel()
        c.port1.onmessage = () => lat.push(performance.now() - t)
        c.port2.postMessage(0)
      })
    }
    addEventListener('keydown', on, true)
    window.__latOff = () => removeEventListener('keydown', on, true)
  })
  const before = await taskMs(cdp)
  for (const key of text) {
    await page.keyboard.type(key)
    await page.waitForTimeout(gap)
  }
  await page.waitForTimeout(settle)
  const cost = ((await taskMs(cdp)) - before) / text.length
  return { cost, latency: await page.evaluate(() => window.__lat) }
}
