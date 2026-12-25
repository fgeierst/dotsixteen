/** Animates a change of the page. Not for anything that follows typing: that would show later. The types are used in knob.css. */
export function transition(type: 'theme' | 'panes' | 'replay', update: () => void) {
  if (matchMedia('(prefers-reduced-motion)').matches) update()
  // Turning a phone cuts it short, which is fine.
  else document.startViewTransition({ update, types: [type] }).ready.catch(() => {})
}
