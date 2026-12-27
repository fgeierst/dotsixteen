// Runs inside the dot, once it stands still: makes an image of it without a screenshot, as the app would have to in a
// browser. Copies the page with all styles as they are computed, puts it into an SVG, and draws that on a canvas.
export async function snapshot({ x, y, width, height, color }) {
  const NS = 'http://www.w3.org/1999/xhtml'
  const rules = []
  let missing = 0
  const styleOf = (el, pseudo) => {
    const css = getComputedStyle(el, pseudo)
    let text = ''
    for (const name of css) if (!/^(animation|transition)/.test(name)) text += `${name}:${css.getPropertyValue(name)};`
    return text
  }
  const copy = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue)
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches('script,style,link,meta,title,noscript,template')) return
    let to
    if (node instanceof HTMLCanvasElement || node instanceof HTMLImageElement) {
      to = document.createElementNS(NS, 'img')
      try {
        // An image of another site taints the canvas, and then this throws.
        const flat = document.createElement('canvas')
        flat.width = node.naturalWidth || node.width
        flat.height = node.naturalHeight || node.height
        flat.getContext('2d').drawImage(node, 0, 0)
        to.setAttribute('src', flat.toDataURL())
      } catch {
        missing++
      }
    } else {
      to = node.cloneNode(false)
      if (node === document.body) to = document.createElementNS(NS, 'div')
      if ('value' in node && node.matches('input')) to.setAttribute('value', node.value)
      if (node.matches('textarea')) to.textContent = node.value
      if ('checked' in node) to.toggleAttribute('checked', node.checked)
      if (node.matches('option')) to.toggleAttribute('selected', node.selected)
    }
    to.setAttribute('style', styleOf(node))
    for (const pseudo of ['::before', '::after', '::marker', '::placeholder']) {
      if (pseudo.length < 9 && /^(none|normal)$/.test(getComputedStyle(node, pseudo).content) && pseudo !== '::marker') continue
      if (pseudo === '::marker' && getComputedStyle(node).display !== 'list-item') continue
      if (pseudo === '::placeholder' && !node.matches('input,textarea')) continue
      to.dataset.n ??= rules.length
      rules.push(`[data-n="${to.dataset.n}"]${pseudo}{${styleOf(node, pseudo)}}`)
    }
    if (!node.matches('textarea,img,canvas')) for (const child of (node.shadowRoot ?? node).childNodes) {
      const made = copy(child)
      if (made) to.append(made)
    }
    return to
  }
  const page = document.createElementNS(NS, 'div')
  const [root, body] = [getComputedStyle(document.documentElement), getComputedStyle(document.body)]
  // The background of the page: that of the root, or else of the body.
  const from = root.backgroundImage !== 'none' || root.backgroundColor !== 'rgba(0, 0, 0, 0)' ? root : body
  page.setAttribute('style', `position:relative;width:${innerWidth}px;height:${innerHeight}px;overflow:hidden;background:${from.background};${from.backgroundImage !== 'none' ? `background-size:${from.backgroundSize === 'auto' ? `${document.documentElement.clientWidth}px ${document.documentElement.getBoundingClientRect().height}px` : from.backgroundSize}` : ''}`)
  const made = copy(document.body)
  // In a box like that of the root, so that margins collapse as they did.
  const at = document.documentElement.getBoundingClientRect()
  if (from === body) made.style.background = 'none'
  const place = document.createElementNS(NS, 'div')
  place.setAttribute('style', `position:absolute;left:${at.left}px;top:${at.top}px;width:${at.width}px;height:${at.height}px`)
  place.append(made)
  page.append(place)
  const style = document.createElementNS(NS, 'style')
  style.textContent = rules.join('')
  page.prepend(style)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="${x} ${y} ${width} ${height}"><foreignObject width="${innerWidth}" height="${innerHeight}">${new XMLSerializer().serializeToString(page)}</foreignObject></svg>`
  const image = new Image()
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = new OffscreenCanvas(1200, 630)
  const context = canvas.getContext('2d')
  context.fillStyle = color
  context.fillRect(0, 0, 1200, 630)
  context.drawImage(image, 0, 0)
  const bytes = async (type) => new Uint8Array(await (await canvas.convertToBlob({ type, quality: 0.8 })).arrayBuffer())
  return { png: (await bytes('image/png')).toBase64(), webp: (await bytes('image/webp')).length, svg: svg.length, missing }
}
