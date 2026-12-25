// What the browser shows around the page. Safari takes its color from the body, which #app covers; others from the meta tag.
const meta = () => document.querySelector<HTMLMetaElement>('[name=theme-color]')!

/** For the app: the color of its housing. app.css gives it to the body, and this to the meta tag. Again after a change of theme. */
export function tintAsApp() {
  meta().content = getComputedStyle(document.body).backgroundColor
}

let pixel: OffscreenCanvasRenderingContext2D | undefined

/**
 * For a preview tab, which has nothing of the app: the background of the dot. That can be anything: drawing it on white,
 * which is what is behind a dot, leaves an opaque color, and white for what is none.
 */
export function tintAsDot(color = '') {
  pixel ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
  for (const fill of ['#fff', color]) {
    pixel.fillStyle = fill
    pixel.fillRect(0, 0, 1, 1)
  }
  const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data
  meta().content = document.body.style.background = `rgb(${r}, ${g}, ${b})`
}
