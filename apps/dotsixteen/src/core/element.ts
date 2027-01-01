// Small helpers for what loads later, which is built without a framework.

/**
 * For append() and the like, which take strings too. But some browser extensions replace them with
 * their own, which take all that is added for a node, and throw.
 */
export const text = (content: string) => document.createTextNode(content)

export const element = <K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: (Node | string)[]) => {
  const el = Object.assign(document.createElement(tag), props)
  for (const child of children) el.append(typeof child === 'string' ? text(child) : child)
  return el
}

const SVG = 'http://www.w3.org/2000/svg'
export const icon = (d: string) => {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.appendChild(document.createElementNS(SVG, 'path')).setAttribute('d', d)
  return svg
}

export const style = (css: string) => {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(css)
  document.adoptedStyleSheets.push(sheet)
}

/** A surface grows out of what opened it, see `--glide` in knob.css. Wherever it has found room, so only once it is open. */
export function growFrom(surface: HTMLElement, from: Element) {
  const { left, top, width, height } = from.getBoundingClientRect()
  // These do not count the scale that it starts with.
  if (width) surface.style.transformOrigin = `${left + width / 2 - surface.offsetLeft}px ${top + height / 2 - surface.offsetTop}px`
}

/** What opens from the keyboard is there at once. Also after a click in a menu, when the focus is back in an editor. */
export const byKeyboard = () => !!document.querySelector(':focus-visible')

/**
 * What is removed shrinks, and what is below moves up; `back`, the other way round. By `--glide` of knob.css.
 * Not for what was done with the keyboard. Returns nothing if it does not move.
 */
export function collapse(row: HTMLElement, back = false) {
  if (matchMedia('(prefers-reduced-motion)').matches || byKeyboard()) return
  const order = back ? [1, 0] : [0, 1]
  const from = { height: `${row.offsetHeight}px`, borderTopWidth: getComputedStyle(row).borderTopWidth, overflow: 'clip' }
  const to = { height: '0px', borderTopWidth: '0px', overflow: 'clip' }
  const easing = getComputedStyle(document.documentElement).getPropertyValue('--glide') || 'ease-out'
  for (const part of row.children) part.animate(order.map((i) => [{ scale: '1', opacity: 1 }, { scale: '0.9', opacity: 0 }][i]), { duration: 130, easing: 'ease-out', fill: 'forwards' })
  return row.animate(order.map((i) => [from, to][i]), { duration: 300, easing })
}

/** A click outside closes it, also where the browser does not know closedby. The page behind gets no clicks either way. */
export function closeOutside(dialog: HTMLDialogElement) {
  dialog.setAttribute('closedby', 'any')
  if (!('closedBy' in HTMLDialogElement.prototype)) dialog.addEventListener('click', ({ target, clientX, clientY }) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    if (target === dialog && (clientX < left || clientX > right || clientY < top || clientY > bottom)) dialog.close()
  })
}
