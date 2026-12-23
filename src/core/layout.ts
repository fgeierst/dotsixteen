// Resizable and collapsible panes. Works on the markup alone:
//   .pane            grows by --size among its siblings; its heading holds a button
//   [role=separator] resizes the nearest open pane on each side of it
import { transition } from './transition'

const KEY = 'layout'
const [MIN, MAX, STEP] = [10, 90, 5]

type Saved = Record<string, { size?: string; collapsed?: boolean }>

export function createLayout(main: HTMLElement) {
  const panes = [...main.querySelectorAll<HTMLElement>('.pane, .editors')]
  const separators = [...main.querySelectorAll<HTMLElement>('[role=separator]')]

  const sizeOf = (el: HTMLElement) => Number(el.style.getPropertyValue('--size') || 1)
  const isOpen = (el: Element) => !el.hasAttribute('data-collapsed')

  const save = () => {
    const saved: Saved = {}
    for (const p of panes) saved[p.id] = { size: p.style.getPropertyValue('--size'), collapsed: !isOpen(p) }
    try {
      localStorage.setItem(KEY, JSON.stringify(saved))
    } catch {} // Storage may be blocked. Then the layout lasts until the page closes.
  }

  const neighbor = (el: HTMLElement, direction: 'previousElementSibling' | 'nextElementSibling') => {
    let at = el[direction]
    while (at && (at.role === 'separator' || !isOpen(at))) at = at[direction]
    return at as HTMLElement | null
  }

  const describe = () => {
    for (const s of separators) {
      const [before, after] = [neighbor(s, 'previousElementSibling'), neighbor(s, 'nextElementSibling')]
      // One divider is enough around a collapsed pane: two would do, and be called, the same.
      s.hidden = !after || !before || before !== s.previousElementSibling
      if (!s.hidden) {
        s.ariaValueNow = String(Math.round((sizeOf(before!) / (sizeOf(before!) + sizeOf(after!))) * 100))
        s.ariaValueText = `${s.ariaValueNow}%` // Some would work out 0% for the minimum of 10.
      }
    }
  }

  const resize = (separator: HTMLElement, percent: number) => {
    const [before, after] = [neighbor(separator, 'previousElementSibling'), neighbor(separator, 'nextElementSibling')]
    if (!before || !after) return
    const total = sizeOf(before) + sizeOf(after)
    const share = (Math.min(MAX, Math.max(MIN, percent)) / 100) * total
    before.style.setProperty('--size', share.toFixed(4))
    after.style.setProperty('--size', (total - share).toFixed(4))
    describe()
  }

  const collapse = (pane: HTMLElement, collapsed: boolean) => {
    pane.toggleAttribute('data-collapsed', collapsed)
    pane.querySelector('h2 button')!.ariaExpanded = String(!collapsed)
  }

  for (const s of separators) {
    const vertical = s.ariaOrientation === 'vertical'
    s.ariaValueMin = String(MIN)
    s.ariaValueMax = String(MAX)

    // Capturing the pointer keeps the drag going over the result's iframe.
    s.addEventListener('pointerdown', (e) => {
      if (e.button) return
      s.setPointerCapture(e.pointerId)
      // Without the default, no text gets selected, but neither does the separator get focus.
      e.preventDefault()
      s.focus()
    })
    s.addEventListener('pointermove', (e) => {
      if (!s.hasPointerCapture(e.pointerId)) return
      const a = neighbor(s, 'previousElementSibling')!.getBoundingClientRect()
      const b = neighbor(s, 'nextElementSibling')!.getBoundingClientRect()
      resize(s, vertical ? ((e.clientX - a.left) / (b.right - a.left)) * 100 : ((e.clientY - a.top) / (b.bottom - a.top)) * 100)
    })
    s.addEventListener('lostpointercapture', save)

    s.addEventListener('keydown', (e) => {
      const now = Number(s.ariaValueNow)
      const to = {
        [vertical ? 'ArrowLeft' : 'ArrowUp']: now - STEP,
        [vertical ? 'ArrowRight' : 'ArrowDown']: now + STEP,
        Home: MIN,
        End: MAX,
      }[e.key]
      if (to === undefined) return
      e.preventDefault()
      resize(s, to)
      save()
    })
  }

  for (const pane of panes) {
    const button = pane.querySelector<HTMLElement>(':scope > .pane-head button')
    button?.addEventListener('click', () => {
      transition('panes', () => {
        const focused = document.activeElement
        collapse(pane, isOpen(pane))
        describe()
        // The command palette can collapse the pane that has the focus, or hide the divider that has it.
        if (!focused?.checkVisibility()) button.focus()
        save()
      })
    })
  }

  try {
    const saved: Saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    for (const pane of panes) {
      const { size, collapsed } = saved[pane.id] ?? {}
      if (size && Number(size) > 0) pane.style.setProperty('--size', size)
      if (collapsed) collapse(pane, true)
    }
  } catch {} // Blocked or damaged: use the default.
  describe()
}

/** The skip links. Not `href="#css"`, because the address holds the dot. */
export async function skipTo(pane: string) {
  const el = document.getElementById(pane)!
  el.querySelector<HTMLElement>('.pane-head [aria-expanded="false"]')?.click()
  await document.activeViewTransition?.updateCallbackDone
  el.querySelector<HTMLElement>('textarea, iframe:not([inert])')?.focus()
}
