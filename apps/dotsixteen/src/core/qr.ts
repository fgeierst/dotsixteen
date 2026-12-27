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
    // Any of the eight patterns can be scanned. Looking for the best one takes about six times as long, and in packed text they differ little.
    code = encode(link, { maxVersion: MAX_VERSION, border: BORDER, maskPattern: 0 })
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
  // Squares of whole pixels of the screen: scanners fail on small ones that are blurred or not as wide as others.
  // At most 4 wide, and as many as fit: beside the margins in a narrow window.
  const room = Math.min(2 * (17 + 4 * MAX_VERSION + 2 * BORDER), innerWidth - 56)
  svg.style.width = `${code.size * Math.min(4, Math.floor((room * devicePixelRatio) / code.size) / devicePixelRatio)}px`
  return svg
}
