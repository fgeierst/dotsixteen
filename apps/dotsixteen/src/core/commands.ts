// Opens the dots, on Ctrl/⌘ K and behind the logo, shows or hides the source, on Ctrl/⌘ U, and what follows on copying the link. Both
// are in a chunk of their own.
import { isSignedIn } from './dots'
import { acceptDrops } from './drops'
import type { AppHistory } from '@dotsixteen/dot/editor/app-history'
import type { Layout } from './layout'
import { copyLink, type Session } from './session'
import { MAC } from './ui'

/** What this page is made of, for all that loads later. */
type Shell = {
  history: AppHistory
  session: Session
  layout: Layout
  tell: (message: string) => void
  move: (action: 'undo' | 'redo') => void
  /** Puts it into the bar and the window, and returns it. */
  showTitle: (title: string) => string
  /** Updates the top-right `● public` lamp in `.screen`. `animate`: play the filament warm-up / cool-down. */
  setPublic: (on: boolean, animate?: boolean) => void
}
export type App = Shell & {
  /** Opens the login, or the account. `publish`: make the current dot public right after login. */
  account: (note?: string, publish?: boolean) => void
  /** What there is to say about the account. The event `sync` tells when it changes, and `synced` when the dots may have. */
  syncing: string
}

const load = () => import('./palette')
const loadAccount = () => import('./account')

/**
 * For when a file of this page cannot be loaded. If the server has another version, this page is an old one whose files are
 * gone: it saves the dot and opens the new one. Otherwise, as without a connection, returns false.
 */
async function renew(session: Session) {
  const version = document.querySelector<HTMLMetaElement>('[name=version]')?.content
  // Not through the service worker: it only answers when a page opens.
  const page = await fetch('/').then((r) => r.text()).catch(() => '')
  if (!version || !page.includes('"version"') || page.includes(version) || !(await session.saveAll())) return false
  // Otherwise the service worker would answer with this page again. It has no other, see sw.ts.
  await caches.delete(`app-${version}`)
  location.reload()
  return true
}

export function createCommands(shell: Shell) {
  const app: App = { ...shell, syncing: '', account: (note, publish) => void loadAccount().then((m) => m.openAccount(app, note, publish)).catch(failed) }
  /** Said, not swallowed: on a tablet nobody can look into the console. */
  const failed = (error: unknown) => shell.session.report(`Not opened: ${error}`)
  const sync = () => loadAccount().then((m) => m.start(app)).catch(() => {}) // Offline. The next page tries again.
  /** `byKey`: goes on with the last search. From the logo it starts with the pictures. */
  const openDots = async (byKey = false) => {
    // What is typed before the search has loaded is meant for it, not for the editor.
    let typed = ''
    const hold = (e: KeyboardEvent) => {
      if (e.key.length > 1 || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      typed += e.key
    }
    addEventListener('keydown', hold, true)
    try {
      ;(await load()).toggleDots(app, typed, byKey)
    } catch (error) {
      if (!(await renew(shell.session))) failed(error)
    } finally {
      removeEventListener('keydown', hold, true)
    }
  }
  addEventListener('keydown', (e) => {
    // Not Ctrl K on a Mac: there it deletes to the end of the line.
    if (!/^[ku]$/.test(e.key) || !(MAC ? e.metaKey : e.ctrlKey) || e.key === 'u' && e.altKey) return
    e.preventDefault()
    if (e.key === 'k') void openDots(true)
    // In place of the browser's own, which would show the page of the editor.
    else if (!e.repeat && !document.querySelector('dialog[open]')) shell.layout.viewSource()
  })
  // Files that load later, or at once if the dot already has attached images.
  const extras = () => load().then((m) => m.addExtras(app)).catch(() => {})
  if (shell.session.dot.files?.length) void extras()
  setTimeout(() => {
    if (!shell.session.dot.files?.length) void extras()
    if (isSignedIn()) void sync()
  }, 1000)

  acceptDrops((files) => {
    // The bar says it if the file cannot be used.
    document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
    load().then((m) => m.openDropped(app, files)).catch(() => shell.session.report('Not loaded: the file could not be read'))
  })

  return {
    openDots: () => openDots(),
    /** After signing in elsewhere. `problem` is empty if that went well: then the dots of the account come in. */
    arrive(problem: string) {
      if (problem) return app.account(problem)
      void sync()
      void openDots()
    },
    /** Copies the link at once. Other ways to share are offered after that, also if the dot is too long for a link. */
    async share() {
      const done = await copyLink(shell.session, () => load().then((m) => m.betterLink(app)).catch(() => {}))
      if (done === undefined) return
      if (done) shell.tell(done)
      await load().then((m) => m.offerMore(app, done || 'Too long for a link')).catch(failed)
    },
  }
}
