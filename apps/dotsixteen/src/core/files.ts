// Dots as files, and as Markdown: loads with the dots, a second after the start.
import { element } from './element'
import type { Session } from './session'
import { fileName, fromHtml, toHtml, toMarkdown, toPen } from '@dotsixteen/dot/file'

const CODEPEN = 'https://codepen.io/pen/define'

/** In bytes. More would not fit in a link, and could freeze the page. */
const MAX_SIZE = 10_000_000

/** Opens an HTML file as a new dot. */
export async function openFile({ openNew, report }: Session, file: File) {
  if (!/\.html?$/i.test(file.name) && file.type !== 'text/html') return report('Not loaded: this is not an HTML file')
  if (file.size >= MAX_SIZE) return report('Not loaded: this file is too large for a link')
  let dot
  try {
    dot = fromHtml(await file.text(), file.name)
  } catch {
    return report('Not loaded: the file could not be read')
  }
  await openNew(dot)
}

/** Kept, because a browser may drop an input that nothing refers to while its dialog is open. */
let input: HTMLInputElement

export function pickFile(session: Session) {
  input = document.createElement('input')
  input.type = 'file'
  input.accept = '.html,.htm,text/html'
  input.onchange = () => input.files![0] && openFile(session, input.files![0])
  input.click()
}

/** Opens a copy as a new pen in a new tab. CodePen only takes the code from a form. It keeps the pen once it is saved there. */
export function openInCodePen({ dot }: Session) {
  const form = element('form', { action: CODEPEN, method: 'post', target: '_blank', hidden: true },
    element('input', { type: 'hidden', name: 'data', value: toPen(dot) }))
  document.body.append(form)
  form.submit()
  form.remove()
}

// These return what was done, to be announced. Nothing, if it failed: then the session has reported it.

export async function copyMarkdown({ dot, report }: Session): Promise<string | void> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': toMarkdown(dot) })])
    return 'Copied as Markdown'
  } catch {
    report('Not copied: the browser did not allow it')
  }
}

export function saveHtml({ dot, report }: Session): string | void {
  try {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([toHtml(dot)], { type: 'text/html' }))
    a.download = fileName(dot.title)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    return `Saved as ${a.download}`
  } catch {
    report('Not saved: the file could not be written')
  }
}
