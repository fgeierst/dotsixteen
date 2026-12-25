const SLOW_INTERACTION_MS = 100

/** Warn about real slow interactions, in production too (Zed's `warn_if_gt`), also those before this has loaded. */
export const watchSlowInteractions = () =>
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as PerformanceEventTiming[]) {
      if (e.interactionId) console.warn(`[perf] ${e.name} took ${e.duration}ms to paint (budget ${SLOW_INTERACTION_MS}ms)`)
    }
  }).observe({ type: 'event', buffered: true, durationThreshold: SLOW_INTERACTION_MS })
