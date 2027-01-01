let byKey = false
addEventListener('keydown', () => (byKey = true), true)
addEventListener('pointerdown', () => (byKey = false), true)

/** The last input decides: after a key nothing moves, see d0054. Not by the focus: a field that has it looks the same after a click. */
export const isStill = () => byKey || matchMedia('(prefers-reduced-motion)').matches

/** Animates a change of the page. The types are used in knob.css. */
export function transition(type: 'theme' | 'panes' | 'replay', update: () => void) {
  if (isStill()) update()
  // Turning a phone cuts it short, which is fine.
  else document.startViewTransition({ update, types: [type] }).ready.catch(() => {})
}
