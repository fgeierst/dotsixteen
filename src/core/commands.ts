// Opens the dots, on Ctrl/⌘ K and behind the logo, and what follows on copying the link. Both
// are in a chunk of their own, which must not import code that the app uses: that would split
// the app bundle. So it is passed in.
import { decodeDot } from './codec'
import { FIELDS, LABELS } from './dot'
import { dotUrl, recentDots, timeAgo } from './dots'
import type { History } from '../editor/history'
import { replace } from '../editor/keys'
import type { Layout } from './layout'
import { pickFile } from './pick'
import { copyLink, copyMarkdown, saveHtml, type Session } from './session'
import { currentDot, previewLink } from './store'
import { currentTheme, type Theme } from './theme'

const MAC = /Mac|iP/.test(navigator.platform)

type Shell = {
  history: History
  session: Session
  layout: Layout
  tell: (message: string) => void
  move: (action: 'undo' | 'redo') => void
  duplicate: () => void
  switchTheme: (theme: Theme) => void
  /** Whether Tab moves the focus out of the editors, instead of indenting. */
  tabMoves: () => boolean
  toggleTab: () => void
}
const shared = { FIELDS, LABELS, MAC, copyLink, copyMarkdown, currentDot, currentTheme, decodeDot, dotUrl, pickFile, previewLink, recentDots, replace, saveHtml, timeAgo }
export type App = Shell & typeof shared

const load = () => import('./palette')

export function createCommands(shell: Shell) {
  const app = { ...shell, ...shared }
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
    } finally {
      removeEventListener('keydown', hold, true)
    }
  }
  addEventListener('keydown', (e) => {
    // As in VS Code, which also wants Shift on a Mac.
    if (e.key.toLowerCase() === 'm' && e.ctrlKey && !e.metaKey && !e.altKey && (MAC || !e.shiftKey)) {
      e.preventDefault()
      return shell.toggleTab()
    }
    // Not Ctrl K on a Mac: there it deletes to the end of the line.
    if (e.key !== 'k' || !(MAC ? e.metaKey : e.ctrlKey)) return
    e.preventDefault()
    void openDots(true)
  })
  // Ahead of time, so that they open at once. The help for on-screen keyboards comes with them.
  setTimeout(() => load().then((m) => m.helpTyping(app)).catch(() => {}), 1000)

  return {
    openDots: () => openDots(),
    /** Copies the link at once. Other ways to share are offered after that. */
    async share() {
      const done = await copyLink(shell.session)
      if (!done) return
      shell.tell(done)
      ;(await load()).offerMore(app, done)
    },
  }
}
