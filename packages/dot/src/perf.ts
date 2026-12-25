// User-timing marks: visible in DevTools, read by bench/perf.mjs.
export const mark = (name: string) => performance.mark(name)

/** Runs after the browser has produced the next frame. */
export const afterPaint = (fn: () => void) =>
  requestAnimationFrame(() => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = fn
    port2.postMessage(0)
  })

const SLOW_INTERACTION_MS = 100

/** Warn about real slow interactions, in production too (Zed's `warn_if_gt`). */
export const watchSlowInteractions = () =>
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as PerformanceEventTiming[]) {
      if (e.interactionId) console.warn(`[perf] ${e.name} took ${e.duration}ms to paint (budget ${SLOW_INTERACTION_MS}ms)`)
    }
  }).observe({ type: 'event', durationThreshold: SLOW_INTERACTION_MS })
