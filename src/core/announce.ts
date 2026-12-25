/** Says something to screen readers in a region of the page, for browsers without ariaNotify: Safari, as of 2026-12. */
export function sayInRegion(message: string, { priority = 'normal' }: { priority?: 'normal' | 'high' } = {}) {
  const region = document.createElement('p')
  // Out of sight, on pages with any CSS.
  region.style.cssText = 'position: fixed; clip-path: inset(50%); margin: 0'
  region.ariaLive = priority === 'high' ? 'assertive' : 'polite'
  // What is behind an open dialog is not read out.
  ;(document.querySelector('dialog[open]') ?? document.body).append(region)
  // Only what changes in a region is read out, so it has to be there before.
  setTimeout(() => (region.textContent = message), 100)
  setTimeout(() => region.remove(), 5000)
}

/** Says something to screen readers. Adds nothing to `document`, which may be the page of someone else. */
export const announce = (message: string) => (document.ariaNotify ? document.ariaNotify(message) : sayInRegion(message))
