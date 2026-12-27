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

/** A click outside closes it, also where the browser does not know closedby. The page behind gets no clicks either way. */
export function closeOutside(dialog: HTMLDialogElement) {
  dialog.setAttribute('closedby', 'any')
  if (!('closedBy' in HTMLDialogElement.prototype)) dialog.addEventListener('click', ({ target, clientX, clientY }) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    if (target === dialog && (clientX < left || clientX > right || clientY < top || clientY > bottom)) dialog.close()
  })
}
