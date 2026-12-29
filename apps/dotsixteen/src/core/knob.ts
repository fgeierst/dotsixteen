// The two knobs. Time is always there: left is undo, right is redo. The other one takes a number or a color of the code
// that was clicked, or that the cursor is at with Alt and an arrow key. Loads with the dots, a second after the start.
import type { App } from './commands'
import { LABELS, type Field } from '@dotsixteen/dot/dot'
import { COLORS } from '@dotsixteen/dot/colors'
import { element, style } from './element'
import css from './knob.css?inline'
import { numberOf, pieceAt, turnAtCaret } from './pieces'
import { splice } from '@dotsixteen/dot/editor/splice'
import { learnColors } from '@dotsixteen/dot/editor/languages'

/** Pixels per step. */
const [VALUE, NAME, TIME] = [5, 10, 14]
/** Whose numbers are small: a step of 1 would be too much. */
const FINE = /opacity|scale|line-height|duration|delay/i
const FINE_UNIT = /^(r?em|m?s|fr)\b/

/** Degrees per step around the color wheel. */
const HUE = 3

/** Degrees for a step. */
const NOTCH = 24
/** Turning by itself: degrees per millisecond at most, and how long that can take. A replay is about a minute. */
const [FASTEST, LONGEST] = [0.3, 3_600_000]

/** What a replay needs of the time knob. */
export type Dial = {
  /** Turns it evenly from here on, by so many steps per millisecond. Gets there, or comes to rest with 0, within `ease` milliseconds. */
  drive: (speed: number, ease: number) => void
  /** Turns it by so many steps, without doing them. */
  spin: (steps: number) => void
  /** Shows a step on the display. It stays there until it is shown for the last time. */
  show: (now: number, all: number, last?: boolean) => void
  /** Gives the step to screen readers. */
  describe: (now: number, all: number) => void
}

type Held = { by: number; keys: boolean }

/** Turned by dragging to the right or up, and by the arrow keys. */
function turnable(el: HTMLElement, pixels: () => number, hold: (on: boolean) => void, turn: (held: Held) => void) {
  let [last, rest, angle, moved] = [0, 0, 0, false]
  /** While it turns by itself: where it is after so many milliseconds, and how fast. */
  let motor: { animation: Animation; to: number; at: (time: number) => { angle: number; speed: number } } | undefined
  const place = () => el.style.setProperty('--turn', `${angle}deg`)
  const now = () => motor?.at(Number(motor.animation.currentTime ?? 0)) ?? { angle, speed: 0 }
  /** Stops it where it is. */
  const halt = () => {
    if (!motor) return
    angle = now().angle
    place()
    motor.animation.cancel()
    void getComputedStyle(el, '::before').rotate // So that the next turn springs from here, and not from where the motor began.
    delete el.dataset.driven
    motor = undefined
  }
  const spin = (steps: number) => {
    halt()
    angle += Math.max(-3, Math.min(3, steps)) * NOTCH
    place()
  }
  /** An animation of the browser, which goes on evenly while the page is busy with the replay. */
  const drive = (speed: number, ease: number) => {
    const to = Math.min(FASTEST, speed * NOTCH)
    if (to === (motor?.to ?? 0)) return
    const from = now()
    const at = (time: number) => {
      const part = Math.min(1, time / ease)
      const more = to - from.speed
      return {
        // The speed goes along an S, so it neither starts nor ends with a jolt. The angle is the sum of that.
        speed: from.speed + more * part ** 2 * (3 - 2 * part),
        angle: from.angle + from.speed * Math.min(time, ease) + more * ease * (part ** 3 - part ** 4 / 2) + to * Math.max(0, time - ease),
      }
    }
    const duration = to ? LONGEST : ease
    const frames = Array.from({ length: 33 }, (_, i) => (i / 32) * ease)
    if (to) frames.push(duration)
    const before = motor?.animation
    const animation = el.animate(frames.map((time) => ({ offset: time / duration, rotate: `${at(time).angle}deg` })), { duration, pseudoElement: '::before' })
    // Else it waits for the next frame, and stands still for as long as the page is busy.
    animation.startTime = document.timeline.currentTime
    motor = { animation, to, at }
    before?.cancel()
    el.dataset.driven = ''
    if (to) return
    // Below the animation, for when that is over.
    angle = at(ease).angle
    place()
    animation.onfinish = () => {
      motor = undefined
      delete el.dataset.driven
    }
  }
  const by = (steps: number, keys: boolean) => {
    turn({ by: steps, keys })
    spin(steps)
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
    by(e.shiftKey && Math.abs(steps) === 1 ? steps * 10 : steps, true)
  })
  el.addEventListener('keyup', () => hold(false))
  return { by, spin, drive, wasDragged: () => moved }
}

/** Five dots high, three wide. Each row is an octal digit. */
const GLYPHS: Record<string, string> = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71111', 8: '75757', 9: '75717', '-': '00700', '.': '00004', '/': '11244' }

/** Shows a number on the display, in dots, over the name of the dot. It goes by itself, unless it is to stay. */
function createReadout() {
  const name = element('span')
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path = svg.appendChild(document.createElementNS(svg.namespaceURI!, 'path'))
  const el = element('div', { className: 'readout', ariaHidden: 'true' }, name)
  el.append(svg)
  document.querySelector('.screen')!.append(el)
  let timer = 0
  return (title: string, number: string, lamp = '', stay = false) => {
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
    if (!stay) timer = window.setTimeout(() => delete el.dataset.on, 900)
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
  const [x, y] = [Math.sin, (a: number) => -Math.cos(a)].map((f) => `${(1.375 * f((at * Math.PI) / 180)).toFixed(3)}rem`)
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

export function addKnobs({ history, move }: App): Dial {
  style(css)
  const read = createReadout()
  learnColors(COLORS)

  const time = document.querySelector<HTMLElement>('.bar .knob')!
  const count = () => [history.can('undo'), history.can('undo') + history.can('redo')]
  const travel = turnable(time, () => TIME, () => {}, ({ by, keys }) => {
    // The knob takes over from a replay, at the step that it shows.
    history.settle()
    const action = by < 0 ? 'undo' : 'redo'
    // A key says that there is nothing left. While dragging, that is where it stops.
    for (let i = Math.abs(by); i && (keys || history.can(action)); i--) move(action)
    read('time', count().join('/'))
  })
  time.addEventListener('click', () => travel.wasDragged() || travel.by(-1, true))
  const describeTime = (now: number, all: number) => {
    const said = `${now} of ${all} steps`
    if (said === time.ariaValueText) return // Most key presses add to the last step.
    time.ariaValueNow = String(now)
    time.ariaValueMin = '0'
    time.ariaValueMax = String(all)
    time.ariaValueText = said
  }
  history.watch(() => {
    const [now, all] = count()
    describeTime(now, all)
  })

  const sheet = document.querySelector<HTMLElement>('.code-sheet')!
  const mark = element('b')
  /** Lies on the number. */
  const value = element('span', { className: 'value', ariaHidden: 'true' }, mark)
  const knob = element('div', { className: 'knob', role: 'slider', tabIndex: 0, title: 'Turn to change the value. With Shift ten times as fast. In the code: Alt ↑ and ↓.' })
  const patch = element('div', { className: 'patch', hidden: true }, knob)
  let on: { area: HTMLTextAreaElement; start: number; text: string; field: Field; name: string; isName: boolean; turn: (by: number) => Turned } | undefined
  let turning = false

  const unplug = () => {
    // Else the focus would be lost with the knob.
    if (document.activeElement === knob) on?.area.focus()
    on = undefined
    patch.hidden = true
    value.remove()
  }
  /** How far the knob may be from its number, in characters. Beyond that it covers the rest of the line. */
  const REACH = 8
  /** Where the knob ends, in pixels. */
  let edge = 0
  /** Puts the mark on the number, where it is painted, and the cable behind it. `anew`: the knob too, which else stays under the hand for as long as the text leaves room. */
  const place = (anew = false) => {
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
    value.style.cssText = `top: ${y}lh; left: ${from.left - left}px`
    patch.toggleAttribute('data-top', !y)
    // The cable follows the text with each step. Not by a CSS anchor: one was seen to start where a shorter text ended.
    const box = sheet.getBoundingClientRect()
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const cable = Math.min(end, from.left + (text.length + REACH) * from.width) - box.left + rem / 2
    const width = sheet.clientWidth
    // 6rem with its cable, or up to the edge. A longer text pushes the knob on, and at last below the line.
    if (anew) edge = Math.min(cable + 6 * rem, width - rem)
    edge = Math.max(edge, cable + 3 * rem, Math.min(cable + 3.75 * rem, width - rem / 4)) // With a dot of the cable, if there is room.
    patch.toggleAttribute('data-below', edge > width - rem / 4)
    for (const [name, at] of Object.entries({ from: cable, to: edge, middle: from.top + from.height / 2 - box.top + sheet.scrollTop })) patch.style.setProperty(`--${name}`, `${at}px`)
    mark.textContent = text
    if (value.parentElement !== root) root.append(value)
  }
  const describeValue = ({ shown, said, max, ring, at }: Turned) => {
    knob.ariaLabel = `${on!.name}, on the knob`
    const { area, start, text } = on!
    knob.ariaValueNow = shown
    // Without a range it is 0 to 100, and browsers cut off what is outside.
    knob.ariaValueMin = String(Math.min(0, Number(shown)))
    knob.ariaValueMax = String(max ?? Math.max(100, Number(shown)))
    knob.ariaValueText = max ? said : said + /^[a-z%]*/i.exec(area.value.slice(start + text.length))![0]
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
    place(true)
    describeValue(turn(0))
    void patch.offsetWidth
    patch.hidden = false
  }
  const { by: turnValue } = turnable(knob, () => (on?.isName ? NAME : VALUE), (hold) => history.hold(hold ? on?.area : undefined, on), ({ by, keys }) => {
    if (!on) return
    const { area, start, text, name, field } = on
    const turned = on.turn(by)
    on.text = turned.text
    turning = true
    splice(area, start, start + text.length, on.text)
    area.dispatchEvent(new InputEvent('input'))
    turning = false
    place()
    describeValue(turned)
    // The dots only have digits. Of other colors the result says enough.
    if (on.isName) read(turned.text, '')
    else if (!turned.ring) read(name, turned.shown, `var(--${field}-lamp)`)
    // From inside the editor, the knob does not say it itself.
    if (keys && document.activeElement !== knob) document.ariaNotify(`${name} ${knob.ariaValueText}`)
  })

  knob.addEventListener('keydown', (e) => {
    // Back to the code. The value stays as it is.
    if (/^(Enter|Escape)$/.test(e.key)) on?.area.focus()
    // A number has no first or last value. Else the code would scroll.
    else if (!/^(Home|End)$/.test(e.key)) return
    e.preventDefault()
  })

  /** Whether the cursor is on the value, or right beside it. With its unit. */
  const isAtCaret = () => {
    const { area, start, text } = on!
    const end = start + text.length + /^[a-z%]*/i.exec(area.value.slice(start + text.length))![0].length
    return area.selectionStart <= end && area.selectionEnd >= start
  }
  sheet.addEventListener('selectionchange', (e) => {
    if (on && !turning && e.target === on.area && !isAtCaret()) unplug()
  }, true)
  // The arrow keys lead to the next editor.
  sheet.addEventListener('focusin', (e) => {
    if (on && e.target !== on.area && (e.target as Element).matches('textarea')) unplug()
  })
  // Other widths break lines elsewhere.
  new ResizeObserver(() => on && place(true)).observe(sheet)

  // Any other edit moves the text away under it. Capture, because undo sends events that do not bubble.
  sheet.addEventListener('input', () => turning || unplug(), true)
  sheet.addEventListener('mousedown', (e) => {
    if (e.button || patch.contains(e.target as Node)) return
    unplug()
    const area = e.target as HTMLTextAreaElement
    const found = area.matches('textarea') && pieceAt(area, e, '.number, .color')
    if (!found) return
    const { piece, start } = found
    const isColor = piece.matches('.color')
    // Without its unit. Not `0xff`.
    const text = isColor ? piece.textContent : numberOf(piece)
    if (!text) return
    // A finger wants the knob, and not the keyboard, which would cover it.
    if (matchMedia('(pointer: coarse)').matches) {
      e.preventDefault()
      ;(document.activeElement as HTMLElement).blur()
    }
    plug(area, start, text, isColor)
  })
  // Capture: before the editor's own handlers.
  sheet.addEventListener('keydown', (e) => {
    const area = e.target as HTMLTextAreaElement
    const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]
    if (!by || !e.altKey || e.ctrlKey || e.metaKey || !area.matches('textarea') || area.readOnly || area.selectionStart !== area.selectionEnd) return
    const found = turnAtCaret(area)
    if (!found) return
    // The highlighter may paint a leading minus separately, but the knob keeps it with the number.
    if (!on || on.area !== area || on.start + on.text.length !== found.start + found.text.length) plug(area, found.start, found.text, found.color)
    e.preventDefault()
    if (!e.repeat) history.hold(area, on)
    turnValue(by * (e.shiftKey ? 10 : 1), true)
  }, true)
  sheet.addEventListener('keyup', () => history.hold())

  return { spin: travel.spin, drive: travel.drive, show: (now, all, last) => read(last ? 'time' : 'replay', `${now}/${all}`, '', !last), describe: describeTime }
}
