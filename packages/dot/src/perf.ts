// User-timing marks: visible in DevTools, read by bench/perf.mjs.
export const mark = (name: string) => performance.mark(name)

/** Runs after the browser has produced the next frame. */
export const afterPaint = (fn: () => void) =>
  requestAnimationFrame(() => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = fn
    port2.postMessage(0)
  })
