// Small helpers for what loads later, which is built without a framework.
export const element = <K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: (Node | string)[]) => {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children)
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
