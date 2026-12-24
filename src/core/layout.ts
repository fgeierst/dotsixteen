// The sheet, the result, and the divider between them. Works on the markup alone:
//   main.app          data-view is `code` or `result`
//   .code-sheet       scrolls one section per language, or those that were picked, under headings that stay in view
//   [role=separator]  moves with the pointer and the keyboard
import { FIELDS, type Field } from './dot'
import { transition } from './transition'

export type Place = Field | 'result'

const KEY = 'layout'
const [MIN, MAX, STEP] = [20, 75, 5]
/** The one rule: in a wide window the sheet is beside the result, in others below it. Also in app.css. */
const WIDE = matchMedia('(min-width: 40rem) and (min-aspect-ratio: 1)')

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!

/** `onShow` hears which languages were picked, or that only the result is shown. */
export function createLayout(onShow: (places: Place[]) => void) {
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

  const side = () => (WIDE.matches ? 'wide' : 'tall')
  const place = (percent = split[side()]) => {
    split[side()] = percent
    for (const s of ['wide', 'tall'] as const) main.parentElement!.style.setProperty(`--${s}`, `${(split[s] = Math.min(MAX, Math.max(MIN, split[s])))}%`)
    separator.ariaOrientation = WIDE.matches ? 'vertical' : 'horizontal'
    // Of 0 to 100, unless said otherwise.
    separator.ariaValueNow = String(Math.round(split[side()]))
  }
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), ...split }))
    } catch {} // Storage may be blocked. Then it lasts until the page closes.
  }
  WIDE.addEventListener('change', () => place())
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
    place(100 * (WIDE.matches ? (e.clientX - width / 2 - a.left) / (b.right - a.left) : (e.clientY - height / 2 - b.top) / (a.bottom - b.top)))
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

  /** The languages that are shown. Empty for all of them. */
  let only: Field[] = []
  const arrange = (result: boolean, fields: Field[], then = () => {}) => {
    const show = () => {
      only = fields.length < FIELDS.length ? fields : []
      main.dataset.view = result ? 'result' : 'code'
      for (const s of sections) s.hidden = !!only.length && !only.includes(s.id as Field)
      onShow(result ? ['result'] : only)
      then()
    }
    if (result === isResult()) show()
    else transition('panes', show)
  }
  const isResult = () => main.dataset.view === 'result'
  const isHidden = (field: Field) => $(`#${field}`).hidden
  const enter = (to: Place, focus: boolean) => {
    if (to !== 'result') code.scrollTop = sections.find((s) => !s.hidden)!.id === to ? 0 : $(`#${to}`).offsetTop
    if (focus) $(`#${to} :is(textarea, iframe:not([inert]))`).focus()
  }

  /** Shows the result, or scrolls to a language. */
  const go = (to: Place, focus = false) => arrange(to === 'result', to !== 'result' && isHidden(to) ? [] : only, () => enter(to, focus))

  /** For the buttons: one language alone, or two of them. Without any, all are shown. The result covers the code, or not. */
  const toggle = (to: Place, focus: boolean) => {
    if (to === 'result') return arrange(!isResult(), only)
    const fields = isResult() ? [to] : only.includes(to) ? only.filter((f) => f !== to) : [...only, to]
    arrange(false, fields, () => enter(isHidden(to) ? only[0] : to, focus))
  }

  /** Adds a language that is not shown, because something has changed in it. */
  const reveal = (field: Field) => {
    if (isHidden(field)) arrange(isResult(), [...only, field], () => enter(field, code.contains(document.activeElement)))
  }

  // The empty space below the last language belongs to it.
  code.addEventListener('click', (e) => e.target === code && sections.findLast((s) => !s.hidden)!.querySelector('textarea')!.focus())

  return { go, toggle, reveal }
}
export type Layout = ReturnType<typeof createLayout>
