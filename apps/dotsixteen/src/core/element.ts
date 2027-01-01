// Small helpers for what loads later, which is built without a framework.
import { isStill } from './transition'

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

/** The curve of all surfaces and rows, from knob.css, which loads before this is needed. */
export const glide = () => getComputedStyle(document.documentElement).getPropertyValue('--glide') || 'ease-out'

/** For a dialog or a popover: the last input before it opens or closes decides if it moves. The motion is in knob.css. */
export const surface = (el: HTMLElement) => el.addEventListener('beforetoggle', () => el.toggleAttribute('data-still', isStill()))

/** It grows out of what opened it. Wherever it has found room, so only once it is open. */
export function growFrom(surface: HTMLElement, from: Element) {
  const { left, top, width, height } = from.getBoundingClientRect()
  // These do not count the scale that it starts with.
  if (width) surface.style.transformOrigin = `${left + width / 2 - surface.offsetLeft}px ${top + height / 2 - surface.offsetTop}px`
}

/**
 * What is removed shrinks, and what is below moves up; `back`, the other way round. By `--glide` of knob.css.
 * Returns nothing if it does not move.
 */
export function collapse(row: HTMLElement, back = false) {
  if (isStill()) return
  const order = back ? [1, 0] : [0, 1]
  const from = { height: `${row.offsetHeight}px`, borderTopWidth: getComputedStyle(row).borderTopWidth, overflow: 'clip' }
  const to = { height: '0px', borderTopWidth: '0px', overflow: 'clip' }
  for (const part of row.children) part.animate(order.map((i) => [{ scale: '1', opacity: 1 }, { scale: '0.9', opacity: 0 }][i]), { duration: 130, easing: 'ease-out', fill: 'forwards' })
  return row.animate(order.map((i) => [from, to][i]), { duration: 300, easing: glide() })
}

/** A click outside closes it, also where the browser does not know closedby. The page behind gets no clicks either way. */
export function closeOutside(dialog: HTMLDialogElement) {
  dialog.setAttribute('closedby', 'any')
  if (!('closedBy' in HTMLDialogElement.prototype)) dialog.addEventListener('click', ({ target, clientX, clientY }) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    if (target === dialog && (clientX < left || clientX > right || clientY < top || clientY > bottom)) dialog.close()
  })
}
