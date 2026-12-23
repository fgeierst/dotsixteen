/** Animates a change of the page. Not for anything that follows typing: that would show later. */
export function transition(update: () => void) {
  if (matchMedia('(prefers-reduced-motion)').matches) update()
  else document.startViewTransition(update)
}
