// Baseline features TypeScript's DOM types do not know yet. Delete when they do.
interface Document {
  /** Baseline since 2026-09. */
  ariaNotify(message: string, options?: { priority?: 'normal' | 'high' }): void
}
interface PerformanceObserverInit {
  /** Baseline since 2025-12. */
  durationThreshold?: number
}
