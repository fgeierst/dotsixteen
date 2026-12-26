/** Keeps the app in the browser, see sw.ts. Without it, as in private windows of some browsers, the app needs a connection to open. */
export function keepOffline() {
  // Not while developing: it would keep showing old code.
  if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {})
}
