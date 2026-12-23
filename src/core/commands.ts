// Opens the command palette on Ctrl/⌘ K. The palette itself is in a chunk of its own, which
// must not import code that the app uses: that would split the app bundle. So it is passed in.
import { decodeDot } from './codec'
import { LABELS } from './dot'
import { dotUrl, recentDots, timeAgo } from './dots'
import { skipTo } from './layout'
import { pickFile } from './pick'
import { copyLink, copyMarkdown, saveHtml, type Session } from './session'
import { currentDot } from './store'
import type { Theme } from './theme'

const MAC = /Mac|iP/.test(navigator.platform)

type Shell = {
  session: Session
  tell: (message: string, spoken?: string) => void
  move: (action: 'undo' | 'redo') => void
  fork: () => void
  openDrawer: () => void
  switchTheme: (theme: Theme) => void
}
const shared = { LABELS, MAC, copyLink, copyMarkdown, currentDot, decodeDot, dotUrl, pickFile, recentDots, saveHtml, skipTo, timeAgo }
export type App = Shell & typeof shared

const load = () => import('./palette')

/** Returns what opens the palette, for a button. */
export function createCommands(shell: Shell) {
  const open = async () => {
    // What is typed before the palette has loaded is meant for it, not for the editor.
    let typed = ''
    const hold = (e: KeyboardEvent) => {
      if (e.key.length > 1 || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      typed += e.key
    }
    addEventListener('keydown', hold, true)
    try {
      const { openPalette } = await load()
      openPalette({ ...shell, ...shared }, typed)
    } finally {
      removeEventListener('keydown', hold, true)
    }
  }
  addEventListener('keydown', (e) => {
    // Not Ctrl K on a Mac: there it deletes to the end of the line.
    if (e.key !== 'k' || !(MAC ? e.metaKey : e.ctrlKey)) return
    e.preventDefault()
    void open()
  })
  // Ahead of time, so that it opens at once.
  setTimeout(() => load().catch(() => {}), 1000)
  return open
}
