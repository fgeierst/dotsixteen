let pixel: OffscreenCanvasRenderingContext2D | undefined

/**
 * Gives what the browser shows around the page the background of the dot. Safari takes it from the body, which #app covers;
 * others from the meta tag. The color comes from the dot, so it can be anything: drawing it on white, which is what
 * is behind a dot, leaves an opaque color, and white for what is none.
 */
export function tint(color = '') {
  pixel ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
  for (const fill of ['#fff', color]) {
    pixel.fillStyle = fill
    pixel.fillRect(0, 0, 1, 1)
  }
  const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data
  document.querySelector<HTMLMetaElement>('[name=theme-color]')!.content = document.body.style.background = `rgb(${r}, ${g}, ${b})`
}
