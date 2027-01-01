// The first error of the dot, in the heading of its language, with the number of its line marked. A click on it goes there,
// and one on the number shows it at the line.
// preview.ts keeps the error from the start; this, which shows it, loads with the dots, a second later.
import type { App } from './commands'
import { element, growFrom, style, surface, text } from './element'
import css from './errors.css?inline'
import { find, moved, type Found } from '@dotsixteen/dot/fault'
import type { Frame } from '@dotsixteen/dot/preview'
import { LABELS } from '@dotsixteen/dot/dot'

/** While someone types, things are half-written. Errors wait for a pause as long as this. */
const QUIET = 500
/** An error that comes late, as after a fetch, is gone for a moment whenever the script runs again. */
const GONE = 1000

export function showErrors({ session, tell }: App) {
  style(css)
  const sheet = document.querySelector<HTMLElement>('.code-sheet')!
  const area = sheet.querySelector<HTMLTextAreaElement>('#js textarea')!
  const gutter = area.parentElement!.querySelector('.code-gutter')!
  const number = element('b')
  const words = element('span', { className: 'message' })
  const place = element('span', {}, element('span', { className: 'spoken' }, 'Line '), number, element('span', { className: 'spoken' }, ': '))
  const button = element('button', { type: 'button', className: 'error' }, place, words)
  const more = element('div', { className: 'error-text', popover: 'auto', tabIndex: 0 })
  surface(more)

  let shown: (Found & { frame: Frame }) | undefined
  let error: Frame['error']
  let typed = -QUIET
  let timer = 0
  let gone = 0
  let told = ''
  /** Someone has worked on it, so what comes next is an answer. */
  let tried = false

  /** Where its line is now. It moves with the edits before it. */
  const start = () => shown?.line && moved(shown.frame.js, area.value, shown.line.start)
  /** Hangs the message below all of its line, which may have several rows. */
  const hang = () => {
    const lines = area.parentElement!.querySelector<HTMLElement>('.code-lines')!
    const row = Number(number.textContent) - 1 - Number(lines.dataset.first)
    ;[...lines.children].forEach((el, i) => (el as HTMLElement).style.setProperty('anchor-name', i === row ? '--error' : ''))
  }
  // The editor writes the numbers again when others come into view.
  const observer = new MutationObserver(() => draw())
  const draw = () => {
    const at = start()
    const edited = !!shown?.line && at === undefined
    if (!shown || edited) {
      // A replay types too, but that is nobody working on it.
      tried ||= edited && !session.replaying()
      if (button.contains(document.activeElement)) area.focus({ preventScroll: true })
      button.remove()
      more.remove()
    } else {
      const heading = document.querySelector(`#${shown.field} h2`)!
      if (button.parentElement !== heading) heading.append(button)
    }
    const line = at === undefined ? '' : String(area.value.slice(0, at).split('\n').length)
    place.hidden = !line
    number.textContent = line
    observer.disconnect()
    const old = gutter.querySelector('b')
    if (old?.textContent !== line) {
      old?.replaceWith(text(old.textContent!))
      gutter.normalize()
      const index = line ? `\n${gutter.textContent}\n`.indexOf(`\n${line}\n`) : -1
      if (index >= 0) {
        const range = new Range()
        range.setStart(gutter.firstChild!, index)
        range.setEnd(gutter.firstChild!, index + line.length)
        range.surroundContents(element('b'))
      }
    }
    observer.observe(gutter, { childList: true })
    if (more.isConnected) hang()
  }

  const update = () => {
    clearTimeout(timer)
    // Most steps on the way are half a thought. When it ends, the result paints once more, and this runs again.
    if (session.replaying()) return
    const frame = session.live()
    if (frame?.error === error) return
    const wait = typed + QUIET - performance.now()
    if (frame?.error && wait > 0) return void (timer = window.setTimeout(update, wait))
    error = frame?.error
    clearTimeout(gone)
    shown = error && { ...find(frame!), frame: frame! }
    if (shown) {
      if (words.textContent !== shown.short) words.textContent = shown.short
      more.textContent = shown.full
    }
    draw()
    // Once, and not again for every run.
    if (!shown) gone = window.setTimeout(() => {
      if (told) tell('No more errors')
      told = ''
    }, GONE)
    else if ((tried || told !== shown.short) && !document.querySelector('main[data-view=result]')) {
      told = shown.short
      tried = false
      tell(`${LABELS[shown.field]}${shown.line ? ` line ${number.textContent}` : ''}: ${told}`)
    }
  }

  /** Shows all of the message, below its line if that is known. */
  const open = () => {
    ;(start() === undefined ? button.parentElement! : area.parentElement!).append(more)
    // The lines there are painted when the browser has scrolled.
    requestAnimationFrame(() => {
      if (!more.isConnected) return
      more.showPopover()
      hang()
      growFrom(more, button)
    })
  }

  // For who enlarges the screen and sees the number, but not the heading. By keyboard, the heading is the way.
  const onNumber = (e: Event) => (e.target as Element).matches('b')
  gutter.addEventListener('mousedown', (e) => onNumber(e) && e.preventDefault()) // The cursor stays where it is.
  gutter.addEventListener('click', (e) => onNumber(e) && open())
  button.addEventListener('click', () => {
    const cut = words.scrollWidth > words.clientWidth
    const { line, short, full } = shown!
    const at = start()
    if (line && at !== undefined) {
      area.setSelectionRange(at + line.column, at + line.column)
      // The browser scrolls to the cursor when the field gets the focus.
      area.blur()
      area.focus()
    }
    // The kind of error alone is not worth it.
    if (cut || !/^(\w+: )?$/.test(full.slice(0, full.lastIndexOf(short)))) open()
  })
  // On the way down: some edits are not made by the browser, and do not come up.
  sheet.addEventListener('input', () => {
    typed = performance.now()
    if (more.isConnected) more.remove()
    if (shown) draw()
    if (timer) update()
  }, true)
  // After preview.ts, which has listened for longer.
  addEventListener('message', update)
  update()
}
