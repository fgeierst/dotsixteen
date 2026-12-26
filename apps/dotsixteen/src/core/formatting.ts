// Format code: from the search, or by key.
// The work is done by format.ts, in the worker.
import type { App } from './commands'

const LANGUAGES = ['html', 'css', 'js'] as const
type Language = (typeof LANGUAGES)[number]

const areaOf = (language: Language) => document.querySelector<HTMLTextAreaElement>(`#${language} .code textarea`)!

/** Where a place in the code is after formatting, which moves only whitespace: next to the same character. */
export function follow(before: string, after: string, offset: number): number {
  let count = before.slice(0, offset).replace(/\s+/g, '').length
  // Before the character that comes next, or else behind the last one.
  const ahead = /\S/.test(before[offset] ?? '')
  if (!ahead && !count) return 0
  if (ahead) count++
  for (let i = 0; i < after.length; i++) if (/\S/.test(after[i]) && !--count) return ahead ? i : i + 1
  return after.length
}

let busy = false

export async function formatCode({ history, LABELS, replace, run, session, tell }: App) {
  if (busy) return
  busy = true
  const areas = LANGUAGES.map((language) => ({ language, area: areaOf(language) }))
  const before = areas.map(({ area }) => area.value)
  try {
    const code = await run('format', Object.fromEntries(LANGUAGES.map((l, i) => [l, before[i]])))
    // What was typed in the meantime wins.
    if (areas.some(({ area }, i) => area.value !== before[i])) return tell('Not formatted: the code has changed')
    const changed = areas.filter(({ language, area }) => code[language] !== area.value)
    for (const { language, area } of changed) {
      const { value, selectionStart, selectionEnd } = area
      const text = code[language]!
      replace(area, 0, value.length, text, follow(value, text, selectionStart), follow(value, text, selectionEnd))
      history.join(true) // All of them are one step to undo.
    }
    tell(changed.length ? `Formatted ${changed.map(({ language }) => LABELS[language]).join(', ')}` : 'Already formatted')
  } catch (error) {
    session.report(`Not formatted: ${error}`)
  } finally {
    history.join(false)
    busy = false
  }
}

/** Ctrl/⌘ S: dots save themselves, so the key is free. */
export function addFormatting(app: App, endReplay: () => void) {
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 's' || !(app.MAC ? e.metaKey : e.ctrlKey) || e.shiftKey || e.altKey) return
    e.preventDefault() // Else the browser saves the page of the editor.
    if (e.repeat || document.querySelector('dialog[open]')) return
    endReplay()
    void formatCode(app)
  })
}
