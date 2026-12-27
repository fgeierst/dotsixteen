// The page that shows one dot as a card: the picture of the app, larger, and with more around the part that matters.
import { draw } from '../../apps/dotsixteen/src/core/picture'
import { guardLoops, parsesScript } from '../../packages/dot/src/loops'

const [WIDTH, HEIGHT] = [1200, 630]
/** The smallest part to show, in pixels of the dot. In the list it is 150: a card is seen larger. */
const CLOSEST = 400

export type Crop = { x: number; y: number; width: number; height: number; color: string }

/** Resolves with the part that is shown, or nothing if the dot has nothing to see. */
export async function showCard(html: string, css: string, js: string): Promise<Crop | undefined> {
  const el = document.querySelector('main')!
  const jobs = { guardLoops, parsesScript }
  let told: { part?: number[]; color?: string } = {}
  addEventListener('message', ({ data }) => data?.part && (told = data))
  const app = { run: async (job: keyof typeof jobs, code: string) => jobs[job](code) } as unknown as Parameters<typeof draw>[0]
  await draw(app, el, { html, css, js })
  await new Promise((done) => setTimeout(done, 50)) // One that loads itself again is taken out.
  const frame = el.querySelector('iframe')
  const { part, color } = told
  if (!frame || !part) return
  const [left, top, right, bottom, wide, high] = part
  const width = Math.min(wide, Math.max(CLOSEST, 1.25 * (right - left), (1.25 * (bottom - top) * WIDTH) / HEIGHT))
  const height = (width * HEIGHT) / WIDTH
  const at = (from: number, to: number, size: number, all: number) => (color ? (from + to - size) / 2 : Math.max(0, Math.min(all - size, (from + to - size) / 2)))
  el.style.background = color || '#fff'
  const crop = { x: at(left, right, width, wide), y: at(top, bottom, height, high), width, height, color: color || '#fff' }
  frame.style.transform = `scale(${WIDTH / width}) translate(${-crop.x}px, ${-crop.y}px)`
  return crop
}
