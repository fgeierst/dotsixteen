// The two knobs. Time is always there: left is undo, right is redo. The other one takes a number or a color of the code
// that was clicked, or that the cursor is at with Alt and an arrow key. Loads with the dots, a second after the start.
import type { App } from './commands'
import type { Field } from './dot'
import { COLORS } from './colors'
import { element, style } from './element'
import css from './knob.css?inline'

/** Pixels per step. */
const [VALUE, NAME, TIME] = [5, 10, 14]
/** Whose numbers are small: a step of 1 would be too much. */
const FINE = /opacity|scale|line-height|duration|delay/i
const FINE_UNIT = /^(r?em|m?s|fr)\b/

/** Degrees per step around the color wheel. */
const HUE = 3

type Held = { by: number; keys: boolean }

/** Turned by dragging to the right or up, and by the arrow keys. */
function turnable(el: HTMLElement, pixels: () => number, hold: (on: boolean) => void, turn: (held: Held) => void) {
  let [last, rest, turns, moved] = [0, 0, 0, false]
  const by = (steps: number, keys: boolean) => {
    turn({ by: steps, keys })
    turns += Math.max(-3, Math.min(3, steps))
    el.style.setProperty('--turn', `${turns * 24}deg`)
  }
  // The focus stays where it is: else the on-screen keyboard would close.
  el.addEventListener('mousedown', (e) => e.preventDefault())
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return
    el.setPointerCapture(e.pointerId)
    ;[last, rest, moved] = [e.clientX - e.clientY, 0, false]
    hold(true)
  })
  el.addEventListener('pointermove', (e) => {
    if (!el.hasPointerCapture(e.pointerId)) return
    rest += e.clientX - e.clientY - last
    last = e.clientX - e.clientY
    const steps = Math.trunc(rest / pixels())
    if (!steps) return
    rest -= steps * pixels()
    moved = true
    by(steps * (e.shiftKey ? 10 : 1), false)
  })
  el.addEventListener('lostpointercapture', () => hold(false))
  el.addEventListener('keydown', (e) => {
    const steps = { ArrowUp: 1, ArrowRight: 1, PageUp: 10, ArrowDown: -1, ArrowLeft: -1, PageDown: -10 }[e.key]
    if (!steps || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    if (!e.repeat) hold(true)
    by(steps, true)
  })
  el.addEventListener('keyup', () => hold(false))
  return { by, wasDragged: () => moved }
}

/** Five dots high, three wide. Each row is an octal digit. */
const GLYPHS: Record<string, string> = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71111', 8: '75757', 9: '75717', '-': '00700', '.': '00004', '/': '11244' }

/** Shows a number on the display, in dots, over the name of the dot. It goes by itself. */
function createReadout() {
  const name = element('span')
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path = svg.appendChild(document.createElementNS(svg.namespaceURI!, 'path'))
  const el = element('div', { className: 'readout', ariaHidden: 'true' }, name)
  el.append(svg)
  document.querySelector('.screen')!.append(el)
  let timer = 0
  return (title: string, number: string, lamp = '') => {
    let [x, d] = [0, '']
    for (const char of number) {
      ;[...GLYPHS[char]].forEach((row, y) => {
        for (let i = 0; i < 3; i++) if (Number(row) & (4 >> i)) d += `M${x + i + 0.5} ${y + 0.5}h0`
      })
      x += char === '.' ? 2 : 4
    }
    name.textContent = title
    path.setAttribute('d', d)
    svg.setAttribute('viewBox', `0 0 ${Math.max(0, x - 1)} 5`)
    el.style.setProperty('--lamp', lamp)
    el.dataset.on = ''
    clearTimeout(timer)
    timer = window.setTimeout(() => delete el.dataset.on, 900)
  }
}

/** What the knob makes of a value: its new text, what to show and to say, and how far it goes. */
type Turned = { text: string; shown: string; said: string; max?: number; ring?: string; at?: number }

function turnNumber(text: string, digits: number) {
  return (by: number): Turned => {
    const next = (Number(text) + by / 10 ** digits).toFixed(digits)
    if (by) text = Number(next) ? next : '0'
    return { text, shown: text, said: text }
  }
}

/** Hue in degrees, lightness from 0 to 1, and the range of the channels, which is 0 for grays. Takes a name or `#rrggbb`. */
function hueOf(color: string) {
  const context = document.createElement('canvas').getContext('2d')!
  context.fillStyle = color
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(String(context.fillStyle).slice(i, i + 2), 16) / 255)
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)]
  const range = max - min
  const hue = !range ? 0 : 60 * (max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4)
  return { hue, light: (max + min) / 2, range }
}

/** Goes through the names, along the color wheel and then the grays, and around again. */
function turnName(text: string, names: string[]) {
  const all = names.map((name) => ({ name, ...hueOf(name) }))
    .sort((a, b) => Number(!a.range) - Number(!b.range) || a.hue - b.hue || a.light - b.light || a.range - b.range)
    // Some colors have two names. One is enough, but not another one than in the code.
    .filter(({ name, hue, light, range }, i, all) => name === text || !all.some((o, j) => o.hue === hue && o.light === light && o.range === range && (o.name === text || j < i)))
  let at = all.findIndex(({ name }) => name === text)
  return (by: number): Turned => {
    at = (((at + by) % all.length) + all.length) % all.length
    const { name } = all[at]
    return { text: name, shown: String(at), said: name, max: all.length - 1 }
  }
}

/** Twelve dots around the knob, as shadows of one. In rem, from its middle. */
const ring = (dot: (i: number) => { at: number; color: string; edge?: string }) => Array.from({ length: 12 }, (_, i) => {
  const { at, color, edge } = dot(i)
  const [x, y] = [Math.sin, (a: number) => -Math.cos(a)].map((f) => `${(1.575 * f((at * Math.PI) / 180)).toFixed(3)}rem`)
  return `${x} ${y} ${color}${edge ? `, ${x} ${y} 0 1px ${edge}` : ''}`
}).join()
const HUES = ring((i) => ({ at: i * 30, color: `light-dark(hsl(${i * 30} 90% 45%), hsl(${i * 30} 100% 62%))` }))
/** From black to white, with a gap below. */
const GRAYS = ring((i) => ({ at: -150 + (i * 300) / 11, color: `hsl(0 0% ${(i * 100) / 11}%)`, edge: '#777' }))

/** Takes `#abc` around the color wheel. Grays are not on it: they get lighter and darker. */
function turnColor(text: string) {
  const alpha = text.length === 9 ? text.slice(7) : text.length === 5 ? text[4].repeat(2) : ''
  const { hue, light, range } = hueOf(text.slice(0, text.length > 5 ? 7 : 4))
  const first = range ? hue : light * 100
  // Always from the first color, so that nothing is lost on the way.
  let at = first
  // Goes on after a whole turn, so that the knob does not turn back.
  let turned = first
  return (by: number): Turned => {
    turned += by * HUE
    at = range ? (at + by * HUE + 3600) % 360 : Math.min(100, Math.max(0, at + by))
    const [h, l] = range ? [at, light] : [0, at / 100]
    const hex = [0, 8, 4].map((n) => {
      const k = (n + h / 30) % 12
      const part = l - (range / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
      return Math.round(part * 255).toString(16).padStart(2, '0')
    }).join('')
    const shown = String(Math.round(at) % (range ? 360 : 101))
    // Back where it was, it is written as it was.
    return { text: Math.abs(at - first) < 0.01 ? text : `#${hex}${alpha}`, shown, said: `${range ? 'hue' : 'lightness'} ${shown}`, max: range ? 359 : 100, ring: range ? HUES : GRAYS, at: range ? turned : -150 + at * 3 }
  }
}

export function addKnobs({ history, move, learnColors, LABELS }: App) {
  style(css)
  const read = createReadout()
  learnColors(COLORS)
  dispatchEvent(new Event('colors'))

  const time = document.querySelector<HTMLElement>('.bar .knob')!
  const count = () => [history.can('undo'), history.can('undo') + history.can('redo')]
  const travel = turnable(time, () => TIME, () => {}, ({ by, keys }) => {
    const action = by < 0 ? 'undo' : 'redo'
    // A key says that there is nothing left. While dragging, that is where it stops.
    for (let i = Math.abs(by); i && (keys || history.can(action)); i--) move(action)
    read('time', count().join('/'))
  })
  time.addEventListener('click', () => travel.wasDragged() || travel.by(-1, true))
  history.watch(() => {
    const [now, all] = count()
    const said = `${now} of ${all} steps`
    if (said === time.ariaValueText) return // Most key presses add to the last step.
    time.ariaValueNow = String(now)
    time.ariaValueMin = '0'
    time.ariaValueMax = String(all)
    time.ariaValueText = said
  })

  const sheet = document.querySelector<HTMLElement>('.code-sheet')!
  const mark = element('b')
  /** Lies on the number and reaches to the end of its line. The cable starts there: see knob.css. */
  const value = element('span', { className: 'value', ariaHidden: 'true' }, mark)
  const knob = element('div', { className: 'knob', role: 'slider', tabIndex: 0, title: 'Turn to change the value. With Shift ten times as fast.' })
  const patch = element('div', { className: 'patch', hidden: true }, knob)
  let on: { area: HTMLTextAreaElement; start: number; text: string; field: Field; name: string; isName: boolean; turn: (by: number) => Turned } | undefined
  let turning = false

  const unplug = () => {
    on = undefined
    patch.hidden = true
    value.remove()
  }
  /** Puts the mark on the number, where it is painted. */
  const place = () => {
    const { area, start, text } = on!
    const before = area.value.slice(0, start)
    const row = before.split('\n').length - 1
    const root = area.parentElement!
    const lines = root.querySelector<HTMLElement>('.code-lines')!
    const line = lines.children[row - Number(lines.dataset.first)]
    if (!line) return
    const range = new Range()
    const { left, top } = root.getBoundingClientRect()
    /** Where the character is that has so many before it, or the whole line. */
    const at = (column: number) => {
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        if (column < node.length) {
          range.setStart(node, column)
          return range.setEnd(node, column + 1), [...range.getClientRects()]
        }
        column -= node.length
      }
      range.selectNodeContents(line)
      return [...range.getClientRects()]
    }
    const [from] = at(start - before.lastIndexOf('\n') - 1)
    if (!from) return
    // A long line has several rows. The cable starts at the end of this one.
    const end = Math.max(...at(Infinity).filter((r) => Math.abs(r.top - from.top) < from.height / 2).map((r) => r.right))
    const y = Math.floor((from.top + from.height / 2 - top) / parseFloat(getComputedStyle(root).lineHeight))
    value.style.cssText = `top: ${y}lh; left: ${from.left - left}px; width: ${end - from.left}px`
    patch.toggleAttribute('data-top', !y)
    mark.textContent = text
    if (value.parentElement !== root) root.append(value)
  }
  const describe = ({ shown, said, max, ring, at }: Turned) => {
    knob.ariaLabel = `${on!.name}, on the knob`
    knob.ariaValueNow = shown
    knob.ariaValueMax = max ? String(max) : null
    knob.ariaValueText = max ? said : null
    // The names have a knob like the numbers.
    patch.toggleAttribute('data-ring', !!ring)
    patch.style.setProperty('--ring', ring ?? '')
    patch.style.setProperty('--at', `${at ?? 0}deg`)
  }
  const plug = (area: HTMLTextAreaElement, start: number, text: string, isColor: boolean) => {
    const section = area.closest('section')!
    const field = section.id as Field
    const line = area.value.slice(area.value.lastIndexOf('\n', start - 1) + 1, start)
    // What it is the value of: `gap` in `gap: 1rem`, `n` in `const n = 1`.
    const name = /([\w$-]+)\s*[:=][^:=;]*$/.exec(line)?.[1] ?? /([\w$-]+)\([^()]*$/.exec(line)?.[1] ?? LABELS[field]
    // A minus that is no subtraction belongs to it.
    if (!isColor && /(^|[^\w)\s-]\s*|\s)-$/.test(line)) [start, text] = [start - 1, `-${text}`]
    const fine = FINE.test(name) || (field === 'css' && FINE_UNIT.test(area.value.slice(start + text.length)))
    const isName = isColor && text[0] !== '#'
    const turn = isName ? turnName(text, COLORS.split(' ')) : isColor ? turnColor(text) : turnNumber(text, Math.max(text.split('.')[1]?.length ?? 0, fine ? 1 : 0))
    on = { area, start, text, field, name, isName, turn }
    if (patch.previousElementSibling !== section) section.after(patch)
    // Again for each number, so that the cable is laid anew.
    patch.hidden = true
    place()
    describe(turn(0))
    void patch.offsetWidth
    patch.hidden = false
  }
  const { by: turnValue } = turnable(knob, () => (on?.isName ? NAME : VALUE), (hold) => history.hold(hold ? on?.area : undefined), ({ by, keys }) => {
    if (!on) return
    const { area, start, text, name, field } = on
    const turned = on.turn(by)
    on.text = turned.text
    turning = true
    area.setRangeText(on.text, start, start + text.length, 'end')
    area.dispatchEvent(new InputEvent('input'))
    turning = false
    place()
    describe(turned)
    // The dots only have digits. Of other colors the result says enough.
    if (on.isName) read(turned.text, '')
    else if (!turned.ring) read(name, turned.shown, `var(--${field}-lamp)`)
    // From inside the editor, the knob does not say it itself.
    if (keys && document.activeElement !== knob) document.ariaNotify(`${name} ${turned.said}`)
  })

  /** How many characters of its line are before a painted piece. */
  const columnOf = (piece: Element) => {
    const range = new Range()
    range.setStart(piece.parentElement!, 0)
    range.setEndBefore(piece)
    return range.toString().length
  }

  // Any other edit moves the text away under it. Capture, because undo sends events that do not bubble.
  sheet.addEventListener('input', () => turning || unplug(), true)
  sheet.addEventListener('mousedown', (e) => {
    if (e.button || patch.contains(e.target as Node)) return
    unplug()
    const area = e.target as HTMLTextAreaElement
    const lines = area.matches('textarea') && area.parentElement!.querySelector<HTMLElement>('.code-lines')
    if (!lines) return
    const at = [...lines.children].findIndex((line) => e.clientY < line.getBoundingClientRect().bottom)
    const piece = [...(lines.children[at]?.querySelectorAll('.number, .color') ?? [])].find((n) => {
      return [...n.getClientRects()].some(({ left, right, top, bottom }) => e.clientX > left - 4 && e.clientX < right + 4 && e.clientY > top - 4 && e.clientY < bottom + 4)
    })
    const isColor = !!piece?.matches('.color')
    // Without its unit. Not `0xff`.
    const text = isColor ? piece!.textContent : /^([+-]?\d*\.?\d+)([a-z%]*)$/i.exec(piece?.textContent ?? '')?.[1]
    if (!text) return
    const row = at + Number(lines.dataset.first)
    const before = area.value.split('\n', row).reduce((sum, l) => sum + l.length + 1, 0)
    // A finger wants the knob, and not the keyboard, which would cover it.
    if (matchMedia('(pointer: coarse)').matches) {
      e.preventDefault()
      ;(document.activeElement as HTMLElement).blur()
    }
    plug(area, before + columnOf(piece!), text, isColor)
  })
  // Capture: before the editor's own handlers.
  sheet.addEventListener('keydown', (e) => {
    const area = e.target as HTMLTextAreaElement
    const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]
    if (!by || !e.altKey || e.ctrlKey || e.metaKey || !area.matches('textarea')) return
    const caret = area.selectionStart
    if (!on || on.area !== area || caret < on.start || caret > on.start + on.text.length) {
      const start = area.value.lastIndexOf('\n', caret - 1) + 1
      const [line] = area.value.slice(start).split('\n', 1)
      const found = [...line.matchAll(/(?<![\w#.])\d*\.?\d+/g)].find((m) => start + m.index <= caret && caret <= start + m.index + m[0].length)
      const lines = area.parentElement!.querySelector<HTMLElement>('.code-lines')!
      const painted = lines.children[area.value.slice(0, start).split('\n').length - 1 - Number(lines.dataset.first)]
      const color = [...(painted?.querySelectorAll('.color') ?? [])].find((c) => start + columnOf(c) <= caret && caret <= start + columnOf(c) + c.textContent.length)
      if (color) plug(area, start + columnOf(color), color.textContent, true)
      else if (found) plug(area, start + found.index, found[0], false)
      else return
    }
    e.preventDefault()
    if (!e.repeat) history.hold(area)
    turnValue(by, true)
  }, true)
  sheet.addEventListener('keyup', () => history.hold())
}
