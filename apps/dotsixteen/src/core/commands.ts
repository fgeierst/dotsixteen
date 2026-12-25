// Opens the dots, on Ctrl/⌘ K and behind the logo, and what follows on copying the link. Both
// are in a chunk of their own, which must not import code that the app uses: that would split
// the app bundle. So it is passed in.
import { run } from '@dotsixteen/dot/background'
import { decodeDot } from '@dotsixteen/dot/codec'
import { FIELDS, LABELS } from '@dotsixteen/dot/dot'
import { deleteDot, dotUrl, recentDots } from './dots'
import { acceptDrops } from './drops'
import type { History } from '@dotsixteen/dot/editor/history'
import { replace } from '@dotsixteen/dot/editor/keys'
import { splice } from '@dotsixteen/dot/editor/splice'
import { marking } from '@dotsixteen/dot/editor/editor'
import { GROUPS } from '@dotsixteen/dot/editor/grammars'
import { learnColors } from '@dotsixteen/dot/editor/tokenize'
import { PLAY } from './ui'
import type { Layout } from './layout'
import { copy, copyLink, type Session } from './session'
import { atLink, currentDot, currentSource, previewLink, setSource } from './store'
import { tintAsApp } from './tint'
import { transition } from './transition'

const MAC = /Mac|iP/.test(navigator.platform)

type Shell = {
  history: History
  session: Session
  layout: Layout
  tell: (message: string) => void
  move: (action: 'undo' | 'redo') => void
  fork: () => void
}
const shared = { splice, PLAY, transition, tintAsApp, atLink, copy, currentSource, setSource, learnColors, marking, GROUPS, FIELDS, LABELS, MAC, copyLink, currentDot, decodeDot, deleteDot, dotUrl, previewLink, recentDots, replace, run }
export type App = Shell & typeof shared & { publish: () => void }

const load = () => import('./palette')

export function createCommands(shell: Shell) {
  const app: App = { ...shell, ...shared, publish: () => publish() }
  /** Said, not swallowed: on a tablet nobody can look into the console. */
  const failed = (error: unknown) => shell.session.report(`The menu did not open. ${error}`)
  /** `note`: what came of signing in, if that is where the page comes from. */
  const publish = (note?: string) => import('./publish').then((m) => m.openPublish(app, note)).catch(failed)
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
  setTimeout(() => load().then((m) => m.addExtras(app)).catch(() => {}), 1000)

  acceptDrops((file) => {
    // The bar says it if the file cannot be used.
    document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
    load().then((m) => m.openDropped(app, file)).catch(() => shell.session.report('Not loaded: the file could not be read'))
  })

  return {
    openDots: () => openDots(),
    publish,
    /** Copies the link at once. Other ways to share are offered after that. */
    async share() {
      const done = await copyLink(shell.session)
      if (!done) return
      shell.tell(done)
      await load().then((m) => m.offerMore(app, done)).catch(failed)
    },
  }
}
