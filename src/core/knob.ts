// The two knobs. Time is always there: left is undo, right is redo. The other one takes a number of the code that was
// clicked, or that the cursor is at with Alt and an arrow key. Loads with the dots, a second after the start.
import type { App } from './commands'
import type { Field } from './dot'
import { element, style } from './element'
import css from './knob.css?inline'

/** Pixels per step. */
const [VALUE, TIME] = [5, 14]
/** Whose numbers are small: a step of 1 would be too much. */
const FINE = /opacity|scale|line-height|duration|delay/i
const FINE_UNIT = /^(r?em|m?s|fr)\b/

type Held = { by: number; keys: boolean }

/** Turned by dragging to the right or up, and by the arrow keys. */
function turnable(el: HTMLElement, pixels: number, hold: (on: boolean) => void, turn: (held: Held) => void) {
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
    const steps = Math.trunc(rest / pixels)
    if (!steps) return
    rest -= steps * pixels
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
    svg.setAttribute('viewBox', `0 0 ${x - 1} 5`)
    el.style.setProperty('--lamp', lamp)
    el.dataset.on = ''
    clearTimeout(timer)
    timer = window.setTimeout(() => delete el.dataset.on, 900)
  }
}

export function addKnobs({ history, move, LABELS }: App) {
  style(css)
  const read = createReadout()

  const time = document.querySelector<HTMLElement>('.bar .knob')!
  const count = () => [history.can('undo'), history.can('undo') + history.can('redo')]
  const travel = turnable(time, TIME, () => {}, ({ by, keys }) => {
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
  const knob = element('div', { className: 'knob', role: 'slider', tabIndex: 0, title: 'Turn to change the number. With Shift ten times as fast.' })
  const patch = element('div', { className: 'patch', hidden: true }, knob)
  let on: { area: HTMLTextAreaElement; start: number; text: string; field: Field; name: string; digits: number } | undefined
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
    const line = lines.children[row - parseFloat(lines.style.top)]
    if (!line) return
    const range = new Range()
    const left = root.getBoundingClientRect().left - root.scrollLeft
    /** Where the character is that has so many before it. */
    const at = (column: number) => {
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        if (column < node.length) {
          range.setStart(node, column)
          return range.setEnd(node, column + 1), range.getBoundingClientRect().left - left
        }
        column -= node.length
      }
      range.selectNodeContents(line)
      return range.getBoundingClientRect().right - left
    }
    const from = at(start - before.lastIndexOf('\n') - 1)
    value.style.cssText = `top: ${row}lh; left: ${from}px; width: ${at(Infinity) - from}px`
    mark.textContent = text
    if (value.parentElement !== root) root.append(value)
  }
  const describe = () => {
    knob.ariaLabel = `${on!.name}, on the knob`
    knob.ariaValueNow = on!.text
  }
  const plug = (area: HTMLTextAreaElement, start: number, text: string) => {
    const section = area.closest('section')!
    const field = section.id as Field
    const line = area.value.slice(area.value.lastIndexOf('\n', start - 1) + 1, start)
    // What it is the value of: `gap` in `gap: 1rem`, `n` in `const n = 1`.
    const name = /([\w$-]+)\s*[:=][^:=;]*$/.exec(line)?.[1] ?? /([\w$-]+)\([^()]*$/.exec(line)?.[1] ?? LABELS[field]
    // A minus that is no subtraction belongs to it.
    if (/(^|[^\w)\s-]\s*|\s)-$/.test(line)) [start, text] = [start - 1, `-${text}`]
    const fine = FINE.test(name) || (field === 'css' && FINE_UNIT.test(area.value.slice(start + text.length)))
    on = { area, start, text, field, name, digits: Math.max(text.split('.')[1]?.length ?? 0, fine ? 1 : 0) }
    if (patch.previousElementSibling !== section) section.after(patch)
    // Again for each number, so that the cable is laid anew.
    patch.hidden = true
    place()
    describe()
    void patch.offsetWidth
    patch.hidden = false
  }
  const { by: turnValue } = turnable(knob, VALUE, (hold) => history.hold(hold ? on?.area : undefined), ({ by, keys }) => {
    if (!on) return
    const { area, start, text, name, digits, field } = on
    const next = (Number(text) + by / 10 ** digits).toFixed(digits)
    on.text = Number(next) ? next : '0'
    turning = true
    area.setRangeText(on.text, start, start + text.length, 'end')
    area.dispatchEvent(new InputEvent('input'))
    turning = false
    place()
    describe()
    read(name, on.text, `var(--${field}-lamp)`)
    // From inside the editor, the knob does not say it itself.
    if (keys && document.activeElement !== knob) document.ariaNotify(`${name} ${on.text}`)
  })

  // Any other edit moves the text away under it. Capture, because undo sends events that do not bubble.
  sheet.addEventListener('input', () => turning || unplug(), true)
  sheet.addEventListener('mousedown', (e) => {
    if (e.button || patch.contains(e.target as Node)) return
    unplug()
    const area = e.target as HTMLTextAreaElement
    const lines = area.matches('textarea') && area.parentElement!.querySelector<HTMLElement>('.code-lines')
    if (!lines) return
    const at = Math.floor((e.clientY - lines.getBoundingClientRect().top) / (lines.offsetHeight / lines.childElementCount))
    const number = [...(lines.children[at]?.querySelectorAll('.number') ?? [])].find((n) => {
      const { left, right } = n.getBoundingClientRect()
      return e.clientX > left - 4 && e.clientX < right + 4
    })
    // Without its unit. Not `0xff`.
    const text = /^([+-]?\d*\.?\d+)([a-z%]*)$/i.exec(number?.textContent ?? '')?.[1]
    if (!text) return
    const range = new Range()
    range.setStart(lines.children[at], 0)
    range.setEndBefore(number!)
    const row = at + parseFloat(lines.style.top)
    const before = area.value.split('\n', row).reduce((sum, l) => sum + l.length + 1, 0)
    // A finger wants the knob, and not the keyboard, which would cover it.
    if (matchMedia('(pointer: coarse)').matches) {
      e.preventDefault()
      ;(document.activeElement as HTMLElement).blur()
    }
    plug(area, before + range.toString().length, text)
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
      if (!found) return
      plug(area, start + found.index, found[0])
    }
    e.preventDefault()
    if (!e.repeat) history.hold(area)
    turnValue(by, true)
  }, true)
  sheet.addEventListener('keyup', () => history.hold())
}
