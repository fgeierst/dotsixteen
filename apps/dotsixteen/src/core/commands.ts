// Opens the dots, on Ctrl/⌘ K and behind the logo, and what follows on copying the link. Both
// are in a chunk of their own, which must not import code that the app uses: that would split
// the app bundle. So it is passed in.
import { run } from '@dotsixteen/dot/background'
import { guardLoops } from '@dotsixteen/dot/loops'
import { isModule } from '@dotsixteen/dot/module'
import { decodeDot } from '@dotsixteen/dot/codec'
import { FIELDS, LABELS } from '@dotsixteen/dot/dot'
import { deleteDot, dotUrl, isSignedIn, loadSource, recentDots, savedAccount, saveSource } from './dots'
import { acceptDrops } from './drops'
import type { AppHistory } from '@dotsixteen/dot/editor/app-history'
import { replace } from '@dotsixteen/dot/editor/keys'
import { splice } from '@dotsixteen/dot/editor/splice'
import { marking } from '@dotsixteen/dot/editor/editor'
import { GROUPS, learnColors } from '@dotsixteen/dot/editor/languages'
import { locOf, PLAY } from './ui'
import type { Layout } from './layout'
import { copiedLink, copyLink, type Session } from './session'
import { atLink, currentDot, linkedSteps, packDot, previewLink } from './store'
import { tintAsApp } from './tint'
import { transition } from './transition'

const MAC = /Mac|iP/.test(navigator.platform)

type Shell = {
  history: AppHistory
  session: Session
  layout: Layout
  tell: (message: string) => void
  move: (action: 'undo' | 'redo') => void
  /** Puts it into the bar and the window, and returns it. */
  showTitle: (title: string) => string
}
const shared = { splice, PLAY, locOf, transition, tintAsApp, atLink, isSignedIn, linkedSteps, loadSource, packDot, savedAccount, saveSource, copiedLink: () => copiedLink, learnColors, marking, GROUPS, FIELDS, LABELS, MAC, copyLink, currentDot, decodeDot, deleteDot, dotUrl, previewLink, recentDots, replace, run, guardLoops, isModule }
export type App = Shell & typeof shared & {
  /** Opens the login, or the account. */
  account: (note?: string) => void
  /** For the palette, which cannot import it: that would split the app bundle. */
  loadAccount: typeof loadAccount
  /** What there is to say about the account. The event `sync` tells when it changes, and `synced` when the dots may have. */
  syncing: string
}

const load = () => import('./palette')
const loadAccount = () => import('./account')

export function createCommands(shell: Shell) {
  const app: App = { ...shell, ...shared, syncing: '', loadAccount, account: (note) => void loadAccount().then((m) => m.openAccount(app, note)).catch(failed) }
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
      failed(error)
    } finally {
      removeEventListener('keydown', hold, true)
    }
  }
  addEventListener('keydown', (e) => {
    // Not Ctrl K on a Mac: there it deletes to the end of the line.
    if (e.key !== 'k' || !(MAC ? e.metaKey : e.ctrlKey)) return
    e.preventDefault()
    void openDots(true)
  })
  // Ahead of time, so that they open at once. The knobs, the replay, formatting, the errors and the help for on-screen keyboards come with them.
  setTimeout(() => {
    load().then((m) => m.addExtras(app)).catch(() => {})
    if (isSignedIn()) void sync()
  }, 1000)

  acceptDrops((file) => {
    // The bar says it if the file cannot be used.
    document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
    load().then((m) => m.openDropped(app, file)).catch(() => shell.session.report('Not loaded: the file could not be read'))
  })

  return {
    openDots: () => openDots(),
    /** After signing in elsewhere. `problem` is empty if that went well: then the dots of the account come in. */
    arrive(problem: string) {
      if (problem) return app.account(problem)
      void sync()
      void openDots()
    },
    /** Copies the link at once. Other ways to share are offered after that. */
    async share() {
      const done = await copyLink(shell.session, () => load().then((m) => m.betterLink(app)).catch(() => {}))
      if (!done) return
      shell.tell(done)
      await load().then((m) => m.offerMore(app, done)).catch(failed)
    },
  }
}
