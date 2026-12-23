/** Animates a change of the page. Not for anything that follows typing: that would show later. The types are used in app.css. */
export function transition(type: 'theme' | 'panes', update: () => void) {
  if (matchMedia('(prefers-reduced-motion)').matches) update()
  else document.startViewTransition({ update, types: [type] })
}
