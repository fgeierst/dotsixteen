// What a dot looks like, small: the dot itself in an iframe, so that no pictures need to be made or kept. Its scripts
// run on a clock of our own, which passes the first second and a half as fast as the machine can. Then all stands still,
// and the dot tells where in it something happens. The picture shows only that part.
import { dataUrlMap, rewriteCss, rewriteHtml } from '@dotsixteen/dot/assets'
import type { Attachment } from '@dotsixteen/dot/dot'
import { GUARD } from '@dotsixteen/dot/guard'
import { guardLoops } from '@dotsixteen/dot/loops'
import { isModule } from '@dotsixteen/dot/module'
import { element } from './element'

type Box = [left: number, top: number, right: number, bottom: number]

/** The next picture does not wait longer than this, e.g. for a dot that waits for a CDN. */
const NEXT_AFTER = 1000
/** A dot that has not told by then left its page, or never stands still. */
const GIVE_UP_AFTER = 5000
/** The smallest part to show, in pixels of the dot. Closer up, one could not tell what it is. */
const CLOSEST = 150
/** A loop in the HTML has no guard, and could freeze the app. Then scripts in there do not run. */
const LOOP_IN_HTML = /\b(for|while|do)\b(\s+await)?\s*[({]/
/** Dots without loops skip the guard, as in runner.ts. */
const HAS_LOOP = /\b(for|while)\b/

/**
 * Runs inside the dot, before all else. As text, so it can use nothing from outside of it.
 * `guard` is the name of the function that loops.ts calls in every loop.
 */
function direct(guard: string) {
  /** Milliseconds: what passes for the dot, the time to look at what moves at the end of that, what its scripts may take, and what all may. */
  const [SPAN, LAST, BUDGET, PATIENCE, LOOP_LIMIT] = [1500, 100, 100, 1000, 200]
  /** Larger than this, a part is not worth adding more to. Pixels, for a picture of 7 by 5. */
  const [WIDE, HIGH] = [320, 229]
  const FRAME = 1000 / 60
  const realNow = performance.now.bind(performance)
  const realFrame = requestAnimationFrame
  const realTimeout = setTimeout
  const start = Date.now()
  let now = 0

  // The clock. After the end nothing moves it, so timers and frames never come.
  const tasks = new Map<number, { at: number; every?: number; run: (time: number) => void }>()
  let lastId = 0
  const later = (fn: unknown, at: number, args: unknown[] = [], every?: number) => {
    const run = typeof fn === 'function' ? (time: number) => fn(...(args.length ? args : every === -1 ? [time] : [])) : () => (0, eval)(String(fn))
    tasks.set(++lastId, { at, every: every! > 0 ? every : undefined, run })
    return lastId
  }
  const cancel = (id: number) => void tasks.delete(id)
  const nextFrame = () => (Math.floor(now / FRAME + 0.01) + 1) * FRAME
  Object.assign(self, {
    setTimeout: (fn: unknown, ms?: number, ...args: unknown[]) => later(fn, now + Math.max(1, Number(ms) || 0), args),
    setInterval: (fn: unknown, ms?: number, ...args: unknown[]) => later(fn, now + Math.max(4, Number(ms) || 0), args, Math.max(4, Number(ms) || 0)),
    requestAnimationFrame: (fn: unknown) => later(fn, nextFrame(), [], -1),
    requestIdleCallback: (fn: unknown) => later(fn, now + 1, [{ didTimeout: false, timeRemaining: () => 10 }]),
    clearTimeout: cancel,
    clearInterval: cancel,
    cancelAnimationFrame: cancel,
    cancelIdleCallback: cancel,
    Date: new Proxy(Date, { construct: (T, args) => Reflect.construct(T, args.length ? args : [T.now()]) }),
  })
  performance.now = () => now
  Date.now = () => Math.round(start + now)

  // A picture must not take the focus from the search.
  HTMLElement.prototype.focus = SVGElement.prototype.focus = self.focus = () => {}

  let calls = 0
  let began = 0
  ;(self as unknown as Record<string, () => void>)[guard] = () => {
    if (calls++ % 16) return
    const time = realNow()
    if (!began) {
      began = time
      realTimeout(() => (began = 0))
    } else if (time - began > LOOP_LIMIT) throw new Error('Too long for a picture')
  }

  /** How much happens in an element: it listens, moves or changes. */
  const heat = new Map<Element, number>()
  const warm = (el: unknown, by: number) => {
    if (el instanceof Element) heat.set(el, Math.min(9, (heat.get(el) ?? 0) + by))
  }
  const listen = EventTarget.prototype.addEventListener
  EventTarget.prototype.addEventListener = function (this: EventTarget, ...args: Parameters<typeof listen>) {
    if (/^(click|pointer|mouse|touch|key|input|drag)/.test(args[0])) warm(this, 1)
    return listen.apply(this, args)
  } as typeof listen

  // A browser keeps few WebGL contexts, and gives up the oldest one for a new one: that of the result, behind the pictures.
  const drawn: [HTMLCanvasElement, WebGLRenderingContext][] = []
  const getContext = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, type: string, options?: object) => RenderingContext | null
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
    if (!/webgl/.test(type)) return getContext.call(this, type, options)
    const context = getContext.call(this, type, { ...options, preserveDrawingBuffer: true }) as WebGLRenderingContext | null
    if (context && !drawn.some(([el]) => el === this)) drawn.push([this, context])
    return context
  } as typeof HTMLCanvasElement.prototype.getContext

  /** A canvas, seen from far away. Nothing if it holds images of others. */
  const [COLUMNS, ROWS] = [28, 20]
  const look = (el: HTMLCanvasElement) => {
    try {
      const small = new OffscreenCanvas(COLUMNS, ROWS).getContext('2d', { willReadFrequently: true })!
      small.drawImage(el, 0, 0, COLUMNS, ROWS)
      return small.getImageData(0, 0, COLUMNS, ROWS).data
    } catch {}
  }
  /** Where one look differs from another, or from its own corner. In parts of the canvas. */
  const difference = (a: Uint8ClampedArray, b?: Uint8ClampedArray): Box | undefined => {
    let box: Box | undefined
    for (let i = 0; i < a.length; i += 4) {
      let sum = 0
      for (let j = 0; j < 4; j++) sum += Math.abs(a[i + j] - (b ? b[i + j] : a[j]))
      if (sum < 24) continue
      const [x, y] = [(i / 4) % COLUMNS, Math.floor(i / 4 / COLUMNS)]
      box = join(box, [x / COLUMNS, y / ROWS, (x + 1) / COLUMNS, (y + 1) / ROWS])
    }
    return box
  }
  const join = (a: Box | undefined, b: Box): Box => (a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b)

  /** All that can be seen, and how much happens in it. */
  const findParts = (looks: Map<Element, Uint8ClampedArray | undefined>) => {
    const parts: { box: Box; heat: number }[] = []
    const add = ({ left, top, right, bottom }: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>, heat: number) => {
      const box: Box = [Math.max(0, left), Math.max(0, top), Math.min(innerWidth, right), Math.min(innerHeight, bottom)]
      if (box[2] - box[0] > 1 && box[3] - box[1] > 1) parts.push({ box, heat })
    }
    const range = document.createRange()
    for (const el of [document.body, ...document.body.querySelectorAll('*')].slice(0, 600)) {
      const hot = heat.get(el) ?? 0
      // Of an element with a shadow, only the outside can be asked, as the shadow may be closed.
      const media = el.localName.includes('-') || el.shadowRoot || el.matches('canvas,svg,img,video,input,button,select,textarea,meter,progress,iframe')
      if ((!hot && el.parentElement?.closest('svg')) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      const rect = el.getBoundingClientRect()
      if (el instanceof HTMLCanvasElement) {
        const [before, after] = [looks.get(el), look(el)]
        const moved = before && after && difference(before, after)
        let ink = after && difference(after)
        // In front of scenery that fills the canvas, only what moves counts.
        if (moved && ink && (ink[2] - ink[0]) * (ink[3] - ink[1]) > 0.7) ink = moved
        // Nothing drawn, or one color all over.
        if (after && !ink) {
          if (after[3]) add(rect, hot)
          continue
        }
        const [l, t, r, b] = ink ?? [0, 0, 1, 1]
        const { left, top, width, height } = rect
        add({ left: left + l * width, top: top + t * height, right: left + r * width, bottom: top + b * height }, hot + (moved ? 6 : 1))
        continue
      }
      const css = getComputedStyle(el)
      const paints = css.backgroundImage !== 'none' || ['::before', '::after'].some((p) => !/^(none|normal)$/.test(getComputedStyle(el, p).content))
      if (el === document.body) {
        if (paints || getComputedStyle(document.documentElement).backgroundImage !== 'none') add({ left: 0, top: 0, right: innerWidth, bottom: innerHeight }, 0)
      } else if (media || paints || css.backgroundColor !== 'rgba(0, 0, 0, 0)' || css.boxShadow !== 'none' || (parseFloat(css.borderTopWidth) && css.borderTopStyle !== 'none')) add(rect, hot)
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue!.trim()) continue
        range.selectNodeContents(node)
        // Tighter than its element, which can be as wide as the page.
        add(range.getBoundingClientRect(), hot)
      }
    }
    return parts
  }

  /**
   * The color of the page, if it can go on beyond the edges, so that the part gets into the middle: nothing touches
   * an edge, which would look cut off there.
   */
  const colorAround = (parts: ReturnType<typeof findParts>) => {
    const [root, body] = [getComputedStyle(document.documentElement), getComputedStyle(document.body)]
    if (parts.some(({ box: [l, t, r, b] }) => l < 1 || t < 1 || r > innerWidth - 1 || b > innerHeight - 1)) return
    if (root.backgroundImage !== 'none' || body.backgroundImage !== 'none') return
    const color = [root, body].map((css) => css.backgroundColor).find((color) => color !== 'rgba(0, 0, 0, 0)')
    // The white of the browser, which is another color in a dark scheme.
    if (!color) return /dark/.test(root.colorScheme) ? undefined : '#fff'
    return /rgba|\//.test(color) ? undefined : color // Not if one can see through it.
  }

  const choose = (parts: ReturnType<typeof findParts>): Box | undefined => {
    const isPage = ([l, t, r, b]: Box) => (r - l) * (b - t) > 0.8 * innerWidth * innerHeight
    const fits = ([l, t, r, b]: Box, [wide, high]: number[]) => r - l <= wide && b - t <= high
    const small = parts.filter(({ box, heat }) => heat > 5 || !isPage(box))
    if (!small.length) return parts[0]?.box
    const all = small.reduce<Box | undefined>((box, part) => join(box, part.box), undefined)!
    const coldPage = !small.some((p) => p.heat) && document.documentElement.scrollHeight <= innerHeight + 1
    if (coldPage || fits(all, [WIDE, HIGH])) return all
    // From where the most happens, as far as it stays close. Else from the top.
    const [first, ...others] = small.toSorted((a, b) => b.heat - a.heat)
    let box = first.box
    const limit = [Math.max(WIDE, box[2] - box[0]), Math.max(HIGH, box[3] - box[1])]
    for (const other of others) {
      const larger = join(box, other.box)
      if (fits(larger, limit)) box = larger
    }
    return box
  }

  listen.call(self, 'load', async () => {
    // What waits for the first layout comes with a frame. Out of view there are none.
    await new Promise((done) => {
      realFrame(done)
      realTimeout(done, 100)
    })
    const changes = new MutationObserver((records) => {
      for (const { target, addedNodes } of records) {
        const el = target instanceof Element ? target : target.parentElement
        if (el !== document.body && el !== document.documentElement) warm(el, 3)
        addedNodes.forEach((node) => warm(node, 3))
      }
    })
    changes.observe(document, { subtree: true, childList: true, attributes: true, characterData: true })

    // Each task on its own, so that promises go on in between, and the app stays quick.
    const { port1, port2 } = new MessageChannel()
    const pause = () => new Promise((done) => {
      port1.onmessage = done
      port2.postMessage(0)
    })
    const end = realNow() + PATIENCE
    const pass = async (until: number, budget: number) => {
      while (budget > 0 && realNow() < end) {
        let next: [number, { at: number }] | undefined
        for (const task of tasks) if (!next || task[1].at < next[1].at) next = task
        if (!next || next[1].at > until) break
        const [id, task] = next as [number, { at: number; every?: number; run: (time: number) => void }]
        now = Math.max(now, task.at)
        if (task.every) task.at = now + task.every
        else tasks.delete(id)
        const began = realNow()
        try {
          task.run(now)
        } catch {} // The result tells about errors.
        budget -= realNow() - began
        await pause()
      }
    }
    await pass(SPAN - LAST, BUDGET)
    const looks = new Map([...document.querySelectorAll('canvas')].slice(0, 9).map((el) => [el, look(el)]))
    await pass(now + LAST, BUDGET / 3)
    tasks.clear()

    for (const animation of document.getAnimations()) {
      if (animation.playState !== 'running' || animation.timeline !== document.timeline) continue
      warm((animation.effect as KeyframeEffect).target, 3)
      animation.pause()
      animation.currentTime = SPAN
    }
    for (const svg of document.querySelectorAll('svg')) {
      svg.setCurrentTime(SPAN / 1000)
      svg.pauseAnimations()
    }
    for (const media of document.querySelectorAll<HTMLMediaElement>('video,audio')) media.pause()
    await pause()
    changes.disconnect()

    // What happens can be further down.
    const hottest = [...heat].filter(([el]) => el.isConnected).sort((a, b) => b[1] - a[1])[0]?.[0].getBoundingClientRect()
    if (hottest && (hottest.top >= innerHeight || hottest.bottom <= 0)) scrollTo({ top: scrollY + (hottest.top + hottest.bottom - innerHeight) / 2, behavior: 'instant' })
    const parts = findParts(looks)
    const part = choose(parts)
    const color = colorAround(parts)
    for (const [el, context] of drawn) {
      try {
        // Not only behind an image: once its context is gone, a canvas in the page leaves the whole frame blank.
        const image = new Image()
        image.src = el.toDataURL()
        const css = getComputedStyle(el)
        for (const name of css) image.style.setProperty(name, css.getPropertyValue(name))
        await image.decode()
        el.replaceWith(image)
        context.getExtension('WEBGL_lose_context')?.loseContext()
      } catch {} // Then it stays as it is.
    }
    parent.postMessage({ part: part && [...part, innerWidth, innerHeight], color }, '*')
  })
}

const pageOf = (html: string, css: string, js: string, module: boolean) => {
  // Escaped as in preview.ts. Pictures ask nobody for data, and send none.
  const style = css.replace(/<\/(style)/gi, '<\\/$1')
  const script = js.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '\\x3C!--')
  const policy = `connect-src 'none'; worker-src 'none'${LOOP_IN_HTML.test(html) ? "; script-src 'nonce-dot' https:" : ''}`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>${style}</style><script nonce="dot">(${direct})('${GUARD}');document.currentScript.remove()</script></head><body>${html}\n<script nonce="dot"${module ? ' type="module"' : ''}>${script}</script></body></html>`
}

/** Puts the picture into `el`. Resolves when the next one can be drawn. */
export async function draw(el: HTMLElement, { html, css, js, files }: { html: string; css: string; js: string; files?: readonly Attachment[] }) {
  const map = files?.length ? dataUrlMap(files) : undefined
  if (map) {
    html = rewriteHtml(html, map)
    css = rewriteCss(css, map)
  }
  // In the rare case that the guard breaks the code, it does not run at all. Better than without the guard.
  const guarded = HAS_LOOP.test(js) ? guardLoops(js) : js
  const frame = element('iframe', { tabIndex: -1, inert: true })
  frame.setAttribute('sandbox', 'allow-scripts')
  frame.srcdoc = pageOf(html, css, guarded, isModule(guarded))
  await new Promise<void>((done) => {
    setTimeout(done, NEXT_AFTER)
    const finish = (part?: unknown, color?: unknown) => {
      removeEventListener('message', listen)
      clearTimeout(timer)
      done()
      // It comes from the dot, so it can be anything.
      const [left, top, right, bottom, width, height] = Array.isArray(part) ? part.map(Number) : []
      const [wide, high] = [el.clientWidth, el.clientHeight]
      const shown = Math.min(width, Math.max(CLOSEST, 1.1 * (right - left), (1.1 * (bottom - top) * wide) / high))
      if (!(shown > 0 && wide)) {
        // Nothing to see, such as a dot that only writes to the console. Its code says more.
        frame.remove()
        el.removeAttribute('style') // It may have had a picture until now.
        el.dataset.code = (js || css || html).trim().slice(0, 500)
        return
      }
      if (color) el.style.backgroundColor = String(color)
      const at = (from: number, to: number, size: number, all: number) => {
        const middle = (from + to - size) / 2
        return color ? middle : Math.max(0, Math.min(all - size, middle))
      }
      frame.style.transform = `scale(${wide / shown}) translate(${-at(left, right, shown, width)}px, ${-at(top, bottom, (shown * high) / wide, height)}px)`
      frame.style.opacity = '1'
    }
    const listen = ({ source, data }: MessageEvent) => {
      if (source && source === frame.contentWindow && data && 'part' in Object(data)) finish(data.part, data.color)
    }
    const timer = setTimeout(() => finish(), GIVE_UP_AFTER)
    addEventListener('message', listen)
    // Once more: it went to another page, or loads itself again and again.
    let loaded = false
    frame.addEventListener('load', () => (loaded ? finish() : (loaded = true)))
    el.append(frame)
  })
}
