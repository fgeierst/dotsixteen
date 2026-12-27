// The sheet, the result, and the divider between them. Works on the markup alone:
//   #app              data-alone if the result has the page to itself, data-wide if the code is beside it; index.html sets both first
//   main.app          data-view is `code` or `result`, the same for others to read
//   .code-sheet       scrolls one section per language, under headings that stay in view; data-folded leaves only the heading
//   [role=separator]  moves with the pointer and the keyboard; pulled all the way over the code, or tapped, it leaves the result alone
import { FIELDS, type Field } from '@dotsixteen/dot/dot'
import { transition } from './transition'
import { find } from './ui'

export type Place = Field | 'result'

const [MIN, MAX, STEP] = [20, 75, 5]

export function createLayout() {
  const [app, main, code, separator, bar] = [find('#app'), find('main'), find('.code-sheet'), find('[role=separator]'), find('.bar')]
  const sections = FIELDS.map((f) => find(`#${f}`))

  /** Where the divider is, in percent, for each of the two arrangements. index.html knows it first. */
  const percent = (name: string) => parseFloat(getComputedStyle(app).getPropertyValue(name).slice('round('.length))
  let split = { wide: percent('--wide'), tall: percent('--tall') }

  /** What an on-screen keyboard takes from the height of the page. */
  let covered = 0
  let [width, height] = [innerWidth, innerHeight]
  /** The one rule: in a wide window the sheet is beside the result, in others below it. A keyboard does not change that. */
  const isWide = () => innerWidth >= Math.max(innerHeight + covered, 40 * parseFloat(getComputedStyle(document.documentElement).fontSize))
  let wide = isWide()

  const side = () => (wide ? 'wide' : 'tall')
  const isResult = () => app.hasAttribute('data-alone')
  /** While it is pulled it goes over all of the code, else it leaves room for both. */
  const place = (percent = split[side()], pulled = false) => {
    const [min, max] = !pulled ? [MIN, MAX] : wide ? [0, MAX] : [MIN, 100]
    split[side()] = Math.min(max, Math.max(min, percent))
    app.toggleAttribute('data-pulled', pulled)
    app.style.setProperty(`--${side()}`, `round(${split[side()]}%, 1px)`)
    app.toggleAttribute('data-wide', wide)
    separator.ariaLabel = isResult() ? 'View source' : 'Resize code and result'
    separator.ariaOrientation = wide ? 'vertical' : 'horizontal'
    // Of 0 to 100, unless said otherwise.
    separator.ariaValueNow = String(isResult() ? (wide ? 0 : 100) : Math.round(split[side()]))
    separator.ariaValueText = isResult() ? 'Result alone' : null
  }
  const save = () => {
    try {
      localStorage.setItem('layout', JSON.stringify(split))
    } catch {} // Storage may be blocked. Then it lasts until the page closes.
  }
  /** The bar is above the code in a wide window, else at the bottom. Tab and screen readers go by the markup, so it moves there too. */
  const order = () => {
    const next = wide ? main : main.nextSibling
    // Keeps the focus. Without it, a browser drops that when the window changes its shape.
    if ('moveBefore' in Element.prototype) app.moveBefore(bar, next)
    else app.insertBefore(bar, next)
  }
  addEventListener('resize', () => {
    // With a mouse, somebody has only made the window smaller.
    if (!matchMedia('(pointer: coarse)').matches) covered = 0
    // Another width: the device was turned, and the keyboard stays as it was.
    else if (innerWidth === width) covered = Math.max(0, covered + height - innerHeight)
    ;[width, height] = [innerWidth, innerHeight]
    if (wide === isWide()) return
    wide = !wide
    order()
    place()
  })
  order()
  place()

  /** Where a pull began, how much of the code must be left to keep it, and whether it has moved: a tap has not. */
  let pull = { x: 0, y: 0, alone: 0, split, moved: false, up: false }
  /** How much of the page is on the side of the code, in percent. */
  const codeSide = (e: PointerEvent) => {
    const { left, top, right, bottom } = main.getBoundingClientRect()
    return 100 * (wide ? (e.clientX - left) / (right - left) : (bottom - e.clientY) / (bottom - top))
  }
  // Capturing the pointer keeps the drag going over the result's iframe.
  separator.addEventListener('pointerdown', (e) => {
    if (e.button) return
    separator.setPointerCapture(e.pointerId)
    pull = { x: e.clientX, y: e.clientY, alone: isResult() ? codeSide(e) + 4 : 12, split: { ...split }, moved: false, up: false }
    // Without the default, no text gets selected, but neither does the separator get focus.
    e.preventDefault()
    separator.focus({ focusVisible: false } as FocusOptions)
  })
  separator.addEventListener('pointermove', (e) => {
    if (!separator.hasPointerCapture(e.pointerId)) return
    if (!pull.moved && Math.hypot(e.clientX - pull.x, e.clientY - pull.y) < 4) return
    pull.moved = true
    // The code comes along with the finger.
    if (isResult()) show(false, only)
    const { left, top, right, bottom } = main.getBoundingClientRect()
    const { width, height } = separator.getBoundingClientRect()
    place(100 * (wide ? (e.clientX - width / 2 - left) / (right - left) : (e.clientY - height / 2 - top) / (bottom - top)), true)
  })
  separator.addEventListener('pointerup', () => (pull.up = true))
  separator.addEventListener('lostpointercapture', () => {
    if (!pull.moved) return pull.up && toggle('result', false)
    // How much of the code is left. Out of the result, a short pull is enough.
    const left = wide ? split.wide : 100 - split.tall
    const alone = left < pull.alone
    const settle = () => {
      if (alone) split = pull.split
      place()
      save()
    }
    if (alone) arrange(true, only, settle)
    else if (left < MIN) transition('panes', settle)
    else settle()
  })
  // From assistive technology, which has no pointer. The others are taps, see above.
  separator.addEventListener('click', (e) => e.detail || toggle('result', false))
  separator.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') return toggle('result', false)
    const now = split[side()]
    const to = { ArrowLeft: now - STEP, ArrowUp: now - STEP, ArrowRight: now + STEP, ArrowDown: now + STEP, Home: MIN, End: MAX }[e.key]
    if (to === undefined) return
    e.preventDefault()
    // From the result alone, towards the code: that comes back as it was.
    if (isResult()) return (wide ? to > now : to < now) && toggle('result', false)
    place(to)
    save()
  })

  /** The language that is shown alone. Without one, all are. */
  let only: Field | undefined
  const show = (result: boolean, field: Field | undefined, then = () => {}) => {
    only = field
    app.toggleAttribute('data-alone', result)
    main.dataset.view = result ? 'result' : 'code'
    for (const s of sections) {
      s.toggleAttribute('data-folded', !!only && s.id !== only)
      s.querySelector('button')!.ariaPressed = String(!result && s.id === only)
    }
    place()
    then()
  }
  const arrange = (result: boolean, field: Field | undefined, then?: () => void) => {
    if (result === isResult()) show(result, field, then)
    else transition('panes', () => show(result, field, then))
  }
  const isHidden = (field: Field) => !!only && field !== only
  const enter = (to: Place, focus: boolean) => {
    if (to !== 'result') {
      const { offsetTop, offsetHeight } = find(`#${to}`)
      // What fits in view from the top stays there: a short way to scroll would only cut off the first line.
      // The rest is what the browser keeps free below the focus, see scroll-padding.
      code.scrollTop = only || offsetTop + offsetHeight + 24 <= code.clientHeight ? 0 : offsetTop
    }
    // The others may still be folding: the browser would scroll to where it is now.
    if (focus) find(`#${to} :is(textarea, iframe:not([inert]))`).focus({ preventScroll: !!only })
  }

  /** Shows the result, or scrolls to a language. */
  const go = (to: Place, focus = false) => arrange(to === 'result', to !== 'result' && isHidden(to) ? undefined : only, () => enter(to, focus))

  /** For the headings: one language alone, and the second time all again. For the divider: the result covers the code, or not. */
  const toggle = (to: Place, focus: boolean) => {
    if (to === 'result') arrange(!isResult(), only)
    else arrange(false, only !== to ? to : undefined, () => enter(to, focus))
  }

  /** Shows a language because something has changed in it. */
  const reveal = (field: Field) => {
    if (isHidden(field)) arrange(isResult(), field, () => enter(field, code.contains(document.activeElement)))
  }

  // The empty space below the last language belongs to it.
  code.addEventListener('click', (e) => e.target === code && sections.findLast((s) => !s.matches('[data-folded]'))!.querySelector('textarea')!.focus())

  return { go, toggle, reveal }
}
export type Layout = ReturnType<typeof createLayout>
