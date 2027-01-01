// What follows on copying the link: says so, and offers the In your browser / Public switch and other ways to share.
import type { App } from './commands'
import css from './copied.css?inline'
import { isPublicDot, isSignedIn, savedAccount } from './dots'
import { closeOutside, element, growFrom, icon, style, surface } from './element'
import { copyMarkdown, saveHtml } from './files'
import { ICONS } from './icons'
import { copiedLink, copyLink } from './session'
import { currentDot, linkedSteps, previewLink } from './store'

/** In characters. Discord, for one, takes no more in a message. */
const LONG = 2000

let styled = false
/** For shortcuts.ts too. */
export function styleMore() {
  if (!styled) style(css)
  styled = true
}

let more: HTMLDialogElement | undefined
export const closeMore = () => more?.close()

/** The short `#at=` link for a public dot, or nothing for a browser-only dot. */
export const betterLink = async (app: App) =>
  isSignedIn() && isPublicDot(currentDot())
    ? await import('./account').then((m) => m.linkTo(app)).catch(() => undefined)
    : undefined

/** What the visibility switch note says, before and after flipping. */
function visibilityNote(app: App, isPublic: boolean, tooLong: boolean) {
  if (isPublic) {
    const handle = savedAccount()?.handle
    return `Public on AT Protocol${handle ? ` (@${handle})` : ''}. Syncs to your devices and always shows your latest edits.`
  }
  const count = app.history.can('undo')
  const steps = count ? ` Includes your ${count} earlier ${count === 1 ? 'step' : 'steps'} (including deleted text).` : ''
  return tooLong
    ? `Make it Public on AT Protocol for a short link, or use Save as HTML below.${steps}`
    : `Only in this browser. Make it Public on AT Protocol for a short link.${steps}`
}

/** Native modal confirmation before removing a public dot from AT Protocol. */
function confirmUnpublish(title: string): Promise<boolean> {
  styleMore()
  return new Promise((resolve) => {
    const box = element('dialog', { className: 'confirm-unpublish' })
    box.setAttribute('aria-labelledby', 'unpublish-title')
    box.setAttribute('aria-describedby', 'unpublish-desc')
    closeOutside(box)
    surface(box)
    let answered = false
    const finish = (yes: boolean) => {
      if (answered) return
      answered = true
      box.close()
      setTimeout(() => box.remove(), 200) // When it is out of sight.
      resolve(yes)
    }
    const cancel = element('button', { type: 'button', className: 'key' }, 'Cancel')
    const remove = element('button', { type: 'button', className: 'key ink' }, 'Remove')
    cancel.addEventListener('click', () => finish(false))
    remove.addEventListener('click', () => finish(true))
    box.addEventListener('close', () => finish(false))
    box.append(
      element('h2', { id: 'unpublish-title' }, `Remove “${title || 'Untitled'}” from AT Protocol?`),
      element('p', { id: 'unpublish-desc' }, 'Its short link will stop working. The dot stays in this browser.'),
      element('div', { className: 'confirm-actions' }, cancel, remove),
    )
    document.querySelector('main')!.before(box)
    box.showModal()
    cancel.focus()
  })
}

/** What the switch shows while the server is asked. */
type Watch = {
  /** It begins now: nobody has to log in or to confirm any more. */
  start: () => void
  copied: (done: string, link: string) => void
  /** The server has refused it, so all is as before. */
  refused: (problem: string) => void
}

/** Switches the current dot between In your browser and Public (used by `.more` and the command palette). */
export async function toggleVisibility(app: App, toPublic: boolean, watch?: Watch): Promise<void> {
  const fail = (problem: string) => {
    const text = `${toPublic ? 'Not public' : 'Still public'}: ${problem}`
    app.session.report(text)
    watch?.refused(text)
  }
  if (toPublic && !isSignedIn()) {
    closeMore()
    app.account('', true)
    return
  }
  if (!toPublic && (!isPublicDot(currentDot()) || !(await confirmUnpublish(app.session.dot.title)))) return
  watch?.start()
  try {
    const account = await import('./account')
    let link = ''
    if (toPublic) {
      const published = await account.publishCurrent(app)
      const done = await copyLink(app.session, async () => (link = published || location.href))
      if (!done) return
      watch?.copied(done, link)
      app.tell(done)
      return
    }
    const { refused } = account.unpublishCurrent(app)
    const done = await copyLink(app.session, async () => (link = location.href))
    if (done !== undefined) {
      watch?.copied(done || 'Too long for a link', done ? link : '')
      if (done) app.tell(done)
    }
    const problem = await refused
    if (problem) fail(problem)
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error))
  }
}

/** Green checkmark + spark burst shown next to "Link copied!" when the dialog opens. */
function createCheckIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('copied-check')
  const sparks = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  sparks.setAttribute('d', 'M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M19.8 4.2l-2.1 2.1M6.3 17.7l-2.1 2.1')
  sparks.classList.add('check-sparks')
  const check = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  check.setAttribute('d', 'M5 13l4.5 4.5L19 7.5')
  check.classList.add('check-mark')
  svg.append(sparks, check)
  return svg
}

/** After copying: says so, and offers the In your browser / Public switch and other ways to share. */
export function offerMore(app: App, done: string) {
  const { session, tell } = app
  const isTooLong = done === 'Too long for a link'
  const link = done.startsWith('Link') ? copiedLink() : ''
  // One of them was to copy something else (e.g. Markdown). The focus stays where it is.
  if (!link && !isTooLong && more?.open) {
    more.ariaLabel = more.querySelector('h2 .heading-text')!.textContent = done
    more.querySelectorAll('.visibility, .notes').forEach((el) => el.remove())
    return
  }
  styleMore()
  // Closed first, so that the focus is back where the next one is to return it to.
  more?.close()
  more?.remove()
  const check = createCheckIcon()
  check.toggleAttribute('hidden', isTooLong)
  const headingText = element('span', { className: 'heading-text' }, done)
  const heading = element('h2', {}, check, headingText)
  if (isTooLong) heading.dataset.problem = ''
  const row = (path: string, title: string, run: () => unknown) => {
    const button = element('button', { type: 'button' }, icon(path), title)
    button.addEventListener('click', run)
    return button
  }
  const dialog = more = element('dialog', { className: 'more', ariaLabel: done })
  closeOutside(dialog)
  surface(dialog)
  const close = () => dialog.close()
  // First, so that it gets the focus: a second Enter does no harm there, unlike on the switch.
  const exit = element('button', { type: 'button', className: 'close', ariaLabel: 'Close', title: 'Close' }, icon(ICONS.close))
  exit.addEventListener('click', close)
  // noopener: its own process, so a slow dot there does not slow down typing here.
  const result = element('a', { href: previewLink(), target: '_blank', rel: 'noopener', title: 'Follows your edits while this editor is open' }, icon(ICONS.out), 'Open result in a new tab')
  result.addEventListener('click', close)
  const ways = element('div', {},
    ...('share' in navigator && matchMedia('(pointer: coarse)').matches ? [row(ICONS.send, 'Send with another app', async () => {
      close()
      await navigator.share({ title: session.dot.title, url: link || location.href }).catch(() => {}) // Canceled.
    })] : []),
    result,
    row(ICONS.save, 'Save as HTML', () => {
      close()
      const saved = saveHtml(session)
      if (saved) tell(saved)
    }),
    row(ICONS.copy, 'Copy as Markdown', () => markdown(app)),
  )
  const notes = element('div', { className: 'notes' })
  dialog.append(element('div', {}, heading, exit, notes), ways)

  /** What there is to say about this link. */
  const describe = (currentLink: string) => {
    const isLong = currentLink.length > LONG
    notes.replaceChildren(...[
      currentLink && `${currentLink.includes('#at=') ? 'It always shows the dot as you have it now. ' : ''}What others change is their own copy.`,
      currentLink && linkedSteps() && !isPublicDot(currentDot()) && 'They can also replay it.',
      isLong && 'Some chats may not take a link this long.',
    ].filter((note) => !!note).map((note) => element('p', {}, note as string)))
  }
  if (link) describe(link)
  if (link || isTooLong) {
    notes.after(createVisibilityRocker(app, isTooLong, (nextDone, nextLink) => {
      const problem = nextDone === 'Too long for a link'
      dialog.ariaLabel = headingText.textContent = nextDone
      heading.toggleAttribute('data-problem', problem)
      // Do not replay the checkmark animation on toggle; only hide/show if switching from/to Too long.
      check.toggleAttribute('hidden', problem)
      check.dataset.static = ''
      if (nextLink) describe(nextLink)
      else notes.replaceChildren()
    }))
  }

  const button = document.querySelector<HTMLElement>('.copy')!
  // Not `close`: that comes after the focus is back on the button, which would be read out with the old name.
  dialog.addEventListener('beforetoggle', (e) => (button.ariaLabel = (e as ToggleEvent).newState === 'open' ? 'Copied' : 'Copy link'))
  // Not beside the button: with the result alone, the bar is not shown, and nothing in it.
  document.querySelector('main')!.before(dialog)
  dialog.showModal()
  growFrom(dialog, button)
}

/** Borderless sliding segmented control: In your browser ↔ Public. */
function createVisibilityRocker(app: App, initialTooLong: boolean, onCopy: (done: string, link: string) => void) {
  let tooLong = initialTooLong
  let busy = false

  const thumb = element('span', { className: 'seg-thumb', ariaHidden: 'true' })
  const bulb = element('span', { className: 'seg-bulb', ariaHidden: 'true' })
  const btnBrowser = element('button', { type: 'button', className: 'seg-btn' }, 'In your browser')
  const btnPublic = element('button', { type: 'button', className: 'seg-btn' }, bulb, 'Public')
  const track = element('div', { className: 'seg', role: 'group', ariaLabel: 'Where this dot lives' }, thumb, btnBrowser, btnPublic)
  const note = element('p', { id: 'visibility-note' })
  const error = element('p', { className: 'seg-error', hidden: true })
  track.setAttribute('aria-describedby', note.id)

  const isPublic = () => isSignedIn() && isPublicDot(currentDot())
  const show = (pub: boolean, text = visibilityNote(app, pub, tooLong)) => {
    track.dataset.public = String(pub)
    btnBrowser.ariaPressed = String(!pub)
    btnPublic.ariaPressed = String(pub)
    note.textContent = text
  }
  show(isPublic())

  const flip = async (toPublic: boolean) => {
    if (busy || toPublic === isPublic()) return
    busy = true
    await toggleVisibility(app, toPublic, {
      // At once. The note does not claim it before the server has answered.
      start: () => {
        error.hidden = true
        show(toPublic, toPublic ? 'Making it public…' : 'Removing it from AT Protocol…')
      },
      copied: (done, link) => {
        tooLong = done === 'Too long for a link'
        onCopy(done, link)
      },
      refused: (problem) => {
        error.textContent = problem
        error.hidden = false
      },
    })
    busy = false
    show(isPublic())
  }

  btnBrowser.addEventListener('click', () => void flip(false))
  btnPublic.addEventListener('click', () => void flip(true))

  return element('div', { className: 'visibility' }, track, error, note)
}

export async function markdown(app: App) {
  const done = await copyMarkdown(app.session)
  if (!done) return
  app.tell(done)
  offerMore(app, done)
}
