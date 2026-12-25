class Brush {
  static presets = { thin: { width: 1, color: 'black' }, fat: { width: 12, color: 'tomato' } }
  points = []
  constructor({ width, color }) { this.width = width; this.color = color }
  addPoint(x, y) { this.points.push({ x, y, at: performance.now() }); return this }
  bounds() {
    const xs = this.points.map((p) => p.x)
    return new DOMRect(Math.min(...xs), 0, Math.max(...xs), 10)
  }
}
const surface = document.createElement('canvas')
const pen = surface.getContext('2d', { alpha: false })
let brush = new Brush(Brush.presets.thin)
surface.width = innerWidth * devicePixelRatio
document.body.prepend(surface)
surface.onpointermove = (e) => {
  for (const c of e.getCoalescedEvents()) brush.addPoint(c.clientX, c.clientY)
  const { points: [first, ...rest] } = brush
  pen.lineWidth = brush.width
  pen.moveTo(first.x, first.at)
  rest.forEach(({ x, y }) => pen.lineTo(x, y))
  pen.stroke()
  console.log(brush.bounds().width.toFixed(1))
}
surface.toBlob(async (blob) => {
  const bitmap = await createImageBitmap(blob)
  pen.drawImage(bitmap, 0, 0)
  bitmap.close()
  const image = pen.getImageData(0, 0, 10, 10)
  const average = image.data.reduce((sum, v) => sum + v, 0) / image.data.length
  document.documentElement.style.setProperty('--average', average.toFixed(2))
})
