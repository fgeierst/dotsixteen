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
  svg.removeAttribute('aria-hidden')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', 'QR code of the link')
  // One size for every link, so that nothing jumps when the replay is switched on: at least 2 pixels for each square of
  // the largest code, or what fits beside the margins in a narrow window.
  const room = Math.min(2 * (17 + 4 * MAX_VERSION + 2 * BORDER), innerWidth - 56)
  // Squares of whole pixels of the screen: scanners fail on small ones that are blurred or not as wide as others.
  // What is left over is more white around them, in whole pixels too.
  const pixels = Math.floor(room * devicePixelRatio)
  const square = Math.floor(pixels / code.size)
  const start = -Math.floor((pixels - code.size * square) / 2) / square
  svg.setAttribute('viewBox', `${start} ${start} ${pixels / square} ${pixels / square}`)
  svg.style.width = `${pixels / devicePixelRatio}px`
  return svg
}
