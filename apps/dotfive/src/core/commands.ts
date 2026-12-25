// Opens the dots, on Ctrl/⌘ K and behind the logo, and what follows on copying the link. Both
// are in a chunk of their own, which must not import code that the app uses: that would split
// the app bundle. So it is passed in.
import { run } from '@dotfive/dot/background'
import { decodeDot } from '@dotfive/dot/codec'
import { FIELDS, LABELS } from '@dotfive/dot/dot'
import { deleteDot, dotUrl, recentDots, timeAgo } from './dots'
import type { History } from '@dotfive/dot/editor/history'
import { replace } from '@dotfive/dot/editor/keys'
import { splice } from '@dotfive/dot/editor/splice'
import { marking } from '@dotfive/dot/editor/editor'
import { GROUPS, learnColors } from '@dotfive/dot/editor/tokenize'
import { PLAY } from './ui'
import type { Layout } from './layout'
import { pickFile } from './pick'
import { copyLink, copyMarkdown, saveHtml, type Session } from './session'
import { currentDot, previewLink } from './store'
import { currentTheme, type Theme } from './theme'
import { transition } from './transition'

const MAC = /Mac|iP/.test(navigator.platform)

type Shell = {
  history: History
  session: Session
  layout: Layout
  tell: (message: string) => void
  move: (action: 'undo' | 'redo') => void
  fork: () => void
  switchTheme: (theme: Theme) => void
}
const shared = { splice, PLAY, transition, learnColors, marking, GROUPS, FIELDS, LABELS, MAC, copyLink, copyMarkdown, currentDot, currentTheme, decodeDot, deleteDot, dotUrl, pickFile, previewLink, recentDots, replace, run, saveHtml, timeAgo }
export type App = Shell & typeof shared

const load = () => import('./palette')

export function createCommands(shell: Shell) {
  const app = { ...shell, ...shared }
  /** Said, not swallowed: on a tablet nobody can look into the console. */
  const failed = (error: unknown) => shell.session.report(`The menu did not open. ${error}`)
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

  return {
    openDots: () => openDots(),
    /** Copies the link at once. Other ways to share are offered after that. */
    async share() {
      const done = await copyLink(shell.session)
      if (!done) return
      shell.tell(done)
      await load().then((m) => m.offerMore(app, done)).catch(failed)
    },
  }
}
