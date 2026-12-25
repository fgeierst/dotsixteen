// The sheet, the result, and the divider between them. Works on the markup alone:
//   main.app          data-view is `code` or `result`
//   .code-sheet       scrolls one section per language, under headings that stay in view; data-folded leaves only the heading
//   [role=separator]  moves with the pointer and the keyboard
import { FIELDS, type Field } from './dot'
import { transition } from './transition'

export type Place = Field | 'result'

const KEY = 'layout'
const [MIN, MAX, STEP] = [20, 75, 5]

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!

/** `onShow` hears which language is shown alone, or that the result is. */
export function createLayout(onShow: (place?: Place) => void) {
  const [main, code, separator] = [$('main'), $('.code-sheet'), $('[role=separator]')]
  const sections = FIELDS.map((f) => $(`#${f}`))

  /** Where the divider is, in percent, for each of the two arrangements. */
  let split = { wide: 40, tall: 42 }
  try {
    const { editors, result, wide, tall } = JSON.parse(localStorage.getItem(KEY)!)
    // Versions with panes kept their sizes here.
    const [before, after] = [editors, result].map((pane) => Number(pane?.size || 1))
    split = { wide: wide ?? (before === after ? split.wide : (before / (before + after)) * 100), tall: tall ?? split.tall }
  } catch {} // Blocked, damaged or empty: use the default.

  /** What an on-screen keyboard takes from the height of the page. */
  let covered = 0
  let [width, height] = [innerWidth, innerHeight]
  /** The one rule: in a wide window the sheet is beside the result, in others below it. A keyboard does not change that. */
  const isWide = () => matchMedia('(min-width: 40rem)').matches && innerWidth >= innerHeight + covered
  let wide = isWide()

  const side = () => (wide ? 'wide' : 'tall')
  const place = (percent = split[side()]) => {
    split[side()] = percent
    // On whole pixels, so that its dots are sharp and in the middle.
    for (const s of ['wide', 'tall'] as const) main.parentElement!.style.setProperty(`--${s}`, `round(${(split[s] = Math.min(MAX, Math.max(MIN, split[s])))}%, 1px)`)
    main.parentElement!.toggleAttribute('data-wide', wide)
    separator.ariaOrientation = wide ? 'vertical' : 'horizontal'
    // Of 0 to 100, unless said otherwise.
    separator.ariaValueNow = String(Math.round(split[side()]))
  }
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), ...split }))
    } catch {} // Storage may be blocked. Then it lasts until the page closes.
  }
  addEventListener('resize', () => {
    // With a mouse, somebody has only made the window smaller.
    if (!matchMedia('(pointer: coarse)').matches) covered = 0
    // Another width: the device was turned, and the keyboard stays as it was.
    else if (innerWidth === width) covered = Math.max(0, covered + height - innerHeight)
    ;[width, height] = [innerWidth, innerHeight]
    if (wide === isWide()) return
    wide = !wide
    place()
  })
  place()

  // Capturing the pointer keeps the drag going over the result's iframe.
  separator.addEventListener('pointerdown', (e) => {
    if (e.button) return
    separator.setPointerCapture(e.pointerId)
    // Without the default, no text gets selected, but neither does the separator get focus.
    e.preventDefault()
    separator.focus()
  })
  separator.addEventListener('pointermove', (e) => {
    if (!separator.hasPointerCapture(e.pointerId)) return
    const [a, b] = [$('.sheet'), $('#result')].map((el) => el.getBoundingClientRect())
    const { width, height } = separator.getBoundingClientRect()
    place(100 * (wide ? (e.clientX - width / 2 - a.left) / (b.right - a.left) : (e.clientY - height / 2 - b.top) / (a.bottom - b.top)))
  })
  separator.addEventListener('lostpointercapture', save)
  separator.addEventListener('keydown', (e) => {
    const now = split[side()]
    const to = { ArrowLeft: now - STEP, ArrowUp: now - STEP, ArrowRight: now + STEP, ArrowDown: now + STEP, Home: MIN, End: MAX }[e.key]
    if (to === undefined) return
    e.preventDefault()
    place(to)
    save()
  })

  /** The language that is shown alone. Without one, all are. */
  let only: Field | undefined
  const isResult = () => main.dataset.view === 'result'
  const arrange = (result: boolean, field: Field | undefined, then = () => {}) => {
    const show = () => {
      only = field
      main.dataset.view = result ? 'result' : 'code'
      for (const s of sections) s.toggleAttribute('data-folded', !!only && s.id !== only)
      onShow(result ? 'result' : only)
      then()
    }
    if (result === isResult()) show()
    else transition('panes', show)
  }
  const isHidden = (field: Field) => !!only && field !== only
  const enter = (to: Place, focus: boolean) => {
    if (to !== 'result') code.scrollTop = only || to === 'html' ? 0 : $(`#${to}`).offsetTop
    // The others may still be folding: the browser would scroll to where it is now.
    if (focus) $(`#${to} :is(textarea, iframe:not([inert]))`).focus({ preventScroll: !!only })
  }

  /** Shows the result, or scrolls to a language. */
  const go = (to: Place, focus = false) => arrange(to === 'result', to !== 'result' && isHidden(to) ? undefined : only, () => enter(to, focus))

  /** For the buttons: one language alone, and the second time all again. The result covers the code, or not. */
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

  return { go, toggle, reveal, covered: () => covered }
}
export type Layout = ReturnType<typeof createLayout>
