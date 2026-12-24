// start(engine, 'worker' | 'main'), then ask(text, offset, language).
// In a worker, as an app would do it. On the main thread only to measure: Chromium slows down no workers.
const workers = {
  css: () => new Worker(new URL('./css.worker.js', import.meta.url), { type: 'module' }),
  html: () => new Worker(new URL('./html.worker.js', import.meta.url), { type: 'module' }),
  htmlcss: () => new Worker(new URL('./htmlcss.worker.js', import.meta.url), { type: 'module' }),
  ts6: () => new Worker(new URL('./ts6.worker.js', import.meta.url), { type: 'module' }),
  ts7: () => new Worker(new URL('./ts7.worker.js', import.meta.url), { type: 'module' }),
}
const engines = {
  css: () => import('./engines/css.js'),
  html: () => import('./engines/html.js'),
  htmlcss: () => import('./engines/htmlcss.js'),
  ts6: () => import('./engines/ts6.js'),
  ts7: () => import('./engines/ts7.js'),
}

window.start = (name, where) => {
  if (where === 'main') {
    const loading = engines[name]()
    window.ask = async (text, offset, language) => {
      const engine = await loading
      await engine.ready
      const start = performance.now()
      const items = await engine.run(text, offset, language)
      return { ms: performance.now() - start, count: items.length }
    }
    return
  }
  const worker = workers[name]()
  const waiting = new Map()
  let id = 0
  const failed = (error) => { for (const { reject } of waiting.values()) reject(new Error(error)) }
  worker.onerror = (e) => failed(e.message)
  worker.onmessage = ({ data }) => (data.error ? failed(data.error) : waiting.get(data.id).resolve(data))
  window.ask = (text, offset, language) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject })
    worker.postMessage({ id, text, offset, language })
  })
}
