// A link as a QR code, for a phone that is pointed at the screen.
import { encode } from 'uqr'
import { icon } from './element'

/** With more in it, its squares would be under 2 pixels wide: too small to scan from a screen. About 2,000 characters. */
const MAX_VERSION = 33
/** Scanners need this much white around it, in squares. */
const BORDER = 4

/** Nothing, if the link is too long. */
export function qrCode(link: string): SVGSVGElement | undefined {
  let code
  try {
    code = encode(link, { maxVersion: MAX_VERSION, border: BORDER })
  } catch {
    return
  }
  // One path, with each run of dark squares in a row as a box.
  let path = ''
  code.data.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const start = x
      while (row[x]) x++
      if (x > start) path += `M${start} ${y}h${x - start}v1H${start}z`
    }
  })
  const svg = icon(path)
  svg.setAttribute('class', 'qr')
  svg.setAttribute('viewBox', `0 0 ${code.size} ${code.size}`)
  svg.removeAttribute('aria-hidden')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', 'QR code of the link')
  // Whole pixels, so that all squares are as wide.
  svg.style.width = `${code.size * Math.max(2, Math.min(4, Math.floor(272 / code.size)))}px`
  return svg
}
