// Says something to screen readers, where the browser has no ariaNotify yet: Safari, as of 2026-12.
document.ariaNotify ??= (message, { priority = 'normal' } = {}) => {
  const region = document.createElement('p')
  region.className = 'spoken'
  region.ariaLive = priority === 'high' ? 'assertive' : 'polite'
  // What is behind an open dialog is not read out.
  ;(document.querySelector('dialog[open]') ?? document.body).append(region)
  // Only what changes in a region is read out, so it has to be there before.
  setTimeout(() => (region.textContent = message), 100)
  setTimeout(() => region.remove(), 5000)
}
