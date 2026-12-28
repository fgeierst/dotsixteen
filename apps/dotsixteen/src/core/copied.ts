// What follows on copying the link: says so, and offers other ways to share, with a QR code and the switch for the replay.
import type { App } from './commands'
import css from './copied.css?inline'
import { isSignedIn, loadSource } from './dots'
import { closeOutside, element, icon, style } from './element'
import { copyMarkdown, saveHtml } from './files'
import { ICONS } from './icons'
import { qrCode } from './qr'
import { replayLink } from './replay'
import { copiedLink, copyLink } from './session'
import { isShared, share } from './sharing'
import { currentDot, linkedSteps, previewLink } from './store'

/** Whether this dot has steps of one's own to share, or its record has some. */
export const hasReplay = ({ history }: App) => !!history.can('undo') || !!loadSource(currentDot())?.replay

export function setSharing(app: App, on: boolean) {
  if (!share(currentDot(), on)) return app.session.report('Not changed: the browser does not allow storage'), false
  app.tell(on ? 'This dot is shared with its replay' : 'This dot is shared without its replay')
  return true
}
/** What sharing the replay means. The same whether it is on or off. */
const meaning = ({ history }: App) => {
  const count = history.can('undo')
  const steps = count ? `your ${count} ${count === 1 ? 'step' : 'steps'}` : 'how you made it'
  return isSignedIn()
    ? `Stores ${steps} in your AT Protocol account. Everyone can then watch, not only those with the link.`
    : `Whoever has the link can then watch ${steps}.`
}

let more: HTMLDialogElement | undefined
export const closeMore = () => more?.close()

/** The short link, or one with the steps. Nothing, if the address is the best there is. */
export const betterLink = async (app: App) =>
  (isSignedIn() && (await import('./account').then((m) => m.linkTo(app)).catch(() => undefined))) || replayLink(app)

/** After copying: says so, and offers other ways to share. */
export function offerMore(app: App, done: string) {
  const { session, tell } = app
  const link = done.startsWith('Link') ? copiedLink() : ''
  // One of them was to copy something else. The focus stays where it is.
  if (!link && more?.open) {
    more.ariaLabel = more.querySelector('h2')!.textContent = done
    more.querySelectorAll('.replays, .notes, .qr').forEach((el) => el.remove())
    return
  }
  if (!more) style(css)
  // Closed first, so that the focus is back where the next one is to return it to.
  more?.close()
  more?.remove()
  const heading = element('h2', {}, done)
  const row = (path: string, title: string, run: () => unknown) => {
    const button = element('button', { type: 'button' }, icon(path), title)
    button.addEventListener('click', run)
    return button
  }
  const dialog = more = element('dialog', { className: 'more', ariaLabel: done })
  closeOutside(dialog)
  const close = () => dialog.close()
  // First, so that it gets the focus: a second Enter does no harm there, unlike on the switch.
  const exit = element('button', { type: 'button', className: 'close', ariaLabel: 'Close', title: 'Close' }, icon(ICONS.close))
  exit.addEventListener('click', close)
  // noopener: its own process, so a slow dot there does not slow down typing here.
  const result = element('a', { href: previewLink(), target: '_blank', rel: 'noopener', title: 'Follows your edits while this editor is open' }, icon(ICONS.out), 'Open result in a new tab')
  result.addEventListener('click', close)
  const ways = element('div', {},
    ...('share' in navigator ? [row(ICONS.send, 'Send with another app', async () => {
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
    ...(isSignedIn() ? [] : [row(ICONS.account, 'Log in, for short links', () => {
      close()
      app.account()
    })]),
  )
  const notes = element('div', { className: 'notes' })
  dialog.append(element('div', {}, heading, exit, notes), ways)
  /** What there is to say about this link, and its code. */
  const describe = (link: string) => {
    const qr = qrCode(link)
    const isLonger = !qr && qrCode(link.split('&steps=')[0])
    notes.replaceChildren(...[
      `Whoever opens it sees the result first${link.includes('#at=') ? ', always as you have it now' : ''}. What they change is their own copy.`,
      linkedSteps() && !hasReplay(app) && 'They can also replay it.',
      !qr && `This link is too long for a QR code${isLonger ? ' with the replay' : ''}.${isLonger || isSignedIn() ? '' : ' Log in for a short one, which fits.'} Some chats may not take a link this long.`,
    ].filter((note) => !!note).map((note) => element('p', {}, note as string)))
    dialog.querySelector('.qr')?.remove()
    if (qr) ways.before(qr)
  }
  if (link) describe(link)
  if (link && hasReplay(app)) notes.after(createSwitch(app, (done, link) => {
    dialog.ariaLabel = heading.textContent = done
    if (link) describe(link)
  }))
  const button = document.querySelector<HTMLElement>('.copy')!
  // Not `close`: that comes after the focus is back on the button, which would be read out with the old name.
  dialog.addEventListener('beforetoggle', (e) => (button.ariaLabel = (e as ToggleEvent).newState === 'open' ? 'Copied' : 'Copy link'))
  // Not beside the button: with the result alone, the bar is not shown, and nothing in it.
  document.querySelector('main')!.before(dialog)
  dialog.showModal()
}

/** Whether the replay goes along. Copies the link again, at once: Safari only allows that on the click. */
function createSwitch(app: App, onCopy: (done: string, link: string) => void) {
  const box = element('input', { id: 'share-replay', type: 'checkbox', role: 'switch', checked: isShared(currentDot()) })
  box.setAttribute('aria-describedby', 'share-replay-note')
  box.addEventListener('change', async () => {
    const on = box.checked
    if (!setSharing(app, on)) return void (box.checked = !on)
    let link = ''
    const done = await copyLink(app.session, async () => (link = (await betterLink(app)) || location.href))
    // Not if it was changed again meanwhile.
    if (box.checked !== on) return
    // Else the old one would be taken for this.
    onCopy(done ?? 'Link not copied', done ? link : '')
    if (done) app.tell(done)
  })
  return element('div', { className: 'replays' }, element('label', { htmlFor: box.id }, 'Share replay'), box, element('p', { id: 'share-replay-note' }, meaning(app)))
}

export async function markdown(app: App) {
  const done = await copyMarkdown(app.session)
  if (!done) return
  app.tell(done)
  offerMore(app, done)
}
