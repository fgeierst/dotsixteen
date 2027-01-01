// Peer file sections below the editors (Option E1): grey lamp, filename, small preview on the right,
// text-only Insert and Remove links, drag-to-editor, desktop drop, JPEG resizing, and Delete A (instant + Undo).
import { cleanName, formatBytes, MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES, toDataUrl, totalBytes } from '@dotsixteen/dot/assets'
import type { Attachment, AttachmentType, Field } from '@dotsixteen/dot/dot'
import { replace } from '@dotsixteen/dot/editor/keys'
import type { App } from './commands'
import { collapse, element, glide, style } from './element'
import { boxesOf } from './pieces'
import { isStill } from './transition'
import css from './attachments.css?inline'

/** Longest side in pixels when resizing uploaded JPEGs. */
const MAX_DIM = 1600
/** JPEGs smaller than this and within MAX_DIM are kept as-is to avoid unnecessary recompression. */
const KEEP_AS_IS = 120_000
const QUALITIES = [0.82, 0.72, 0.62, 0.5]
const SCALES = [1, 0.75, 0.56, 0.4]

/** MIME type for dragging an attached file into an editor. */
export const DRAG_TYPE = 'application/x-dot16-file'

const isJpeg = (file: File) => file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)
const isSvg = (file: File) => file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)
export const isSupportedImage = (file: File) => isJpeg(file) || isSvg(file)

/** Decodes a JPEG and resizes/recompresses it until it fits `limit` bytes (and MAX_DIM). */
async function prepareJpeg(file: File, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const original = new Uint8Array(await file.arrayBuffer())
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return null
  }
  try {
    const longest = Math.max(bitmap.width, bitmap.height)
    if (longest <= MAX_DIM && original.byteLength <= Math.min(KEEP_AS_IS, limit)) return original

    const baseScale = longest > MAX_DIM ? MAX_DIM / longest : 1
    let best: Uint8Array<ArrayBuffer> | null = original.byteLength <= limit && longest <= MAX_DIM ? original : null

    for (const factor of SCALES) {
      const width = Math.max(1, Math.round(bitmap.width * baseScale * factor))
      const height = Math.max(1, Math.round(bitmap.height * baseScale * factor))
      const canvas = new OffscreenCanvas(width, height)
      const ctx = canvas.getContext('2d')!
      // White background in case a source image has alpha.
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(bitmap, 0, 0, width, height)

      for (const quality of QUALITIES) {
        const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
        const bytes = new Uint8Array(await blob.arrayBuffer())
        if (bytes.byteLength <= limit) {
          // Keep the original if it was already within MAX_DIM and smaller than re-encoded.
          if (best && best.byteLength < bytes.byteLength) return best
          return bytes
        }
      }
    }
    return best
  } finally {
    bitmap.close()
  }
}

async function prepareSvg(file: File, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (file.size > limit) return null
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.byteLength > limit) return null
  const text = new TextDecoder().decode(bytes)
  if (!/<svg[\s>]/i.test(text)) return null
  return bytes
}

/** Snippet and caret offset (from snippet start) when inserting a file into each editor. */
function snippetFor(field: Field, name: string): [text: string, caret: number] {
  if (field === 'html') {
    const tag = `<img src="${name}" alt="">`
    return [tag, tag.length - 2]
  }
  if (field === 'css') {
    const url = `url("${name}")`
    return [url, url.length]
  }
  if (field === 'md') return [`![](${name})`, 2]
  const str = `'${name}'`
  return [str, str.length]
}

/** Undo/redo stack for file attachment changes (Delete A: instant remove + Undo). */
type FileStep = { before: Attachment[]; after: Attachment[]; label: string }
const fileDone: FileStep[] = []
const fileUndone: FileStep[] = []
let lastTextSteps = 0

let mounted = false
let pickInput: HTMLInputElement

let attachQueue = Promise.resolve()

/** Attaches one or more JPEG/SVG files to the current dot (serialized so rapid drops never overwrite each other). */
export function attachImages(app: App, rawFiles: File[]) {
  return (attachQueue = attachQueue.then(() => attachImagesNow(app, rawFiles)))
}

async function attachImagesNow(app: App, rawFiles: File[]) {
  const { session, tell } = app
  const current = [...(session.dot.files ?? [])]
  let used = totalBytes(current)
  const added: string[] = []
  const problems: string[] = []

  for (const file of rawFiles) {
    if (current.length >= MAX_FILES) {
      problems.push(`max ${MAX_FILES} files`)
      break
    }
    const remaining = MAX_TOTAL_BYTES - used
    if (remaining <= 0) {
      problems.push(`max ${formatBytes(MAX_TOTAL_BYTES)} total`)
      break
    }
    const limit = Math.min(MAX_FILE_BYTES, remaining)
    const type: AttachmentType | '' = isJpeg(file) ? 'image/jpeg' : isSvg(file) ? 'image/svg+xml' : ''
    if (!type) {
      problems.push(`${file.name} is not a JPEG or SVG`)
      continue
    }
    const data = type === 'image/jpeg' ? await prepareJpeg(file, limit) : await prepareSvg(file, limit)
    if (!data) {
      problems.push(`${file.name} could not fit in ${formatBytes(limit)}`)
      continue
    }
    const name = cleanName(file.name, type, current)
    current.push({ name, type, data })
    used += data.byteLength
    added.push(name)
  }

  if (added.length) {
    const before = [...(session.dot.files ?? [])]
    recordFileStep(app, before, current, `Attached ${added.join(', ')}`)
    session.setFiles(current)
  }
  if (problems.length) {
    const note = added.length
      ? `Attached ${added.join(', ')} · skipped: ${problems[0]}`
      : `Not attached: ${problems[0]}`
    session.report(note)
  } else if (added.length) {
    tell(`Attached ${added.join(', ')}`)
  }
}

export function pickImages(app: App) {
  pickInput = document.createElement('input')
  pickInput.type = 'file'
  pickInput.accept = 'image/jpeg,image/svg+xml,.jpg,.jpeg,.svg'
  pickInput.multiple = true
  pickInput.onchange = () => {
    const list = [...(pickInput.files ?? [])]
    if (list.length) void attachImages(app, list)
  }
  pickInput.click()
}

function recordFileStep(app: App, before: Attachment[], after: Attachment[], label: string) {
  lastTextSteps = app.history.can('undo')
  fileDone.push({ before, after, label })
  fileUndone.length = 0
}

/** Undoes or redoes the latest file change if it is newer than text edits. Returns true if handled. */
export function moveFileHistory(app: App, action: 'undo' | 'redo'): boolean {
  if (action === 'undo') {
    if (!fileDone.length || app.history.can('undo') > lastTextSteps) return false
    const step = fileDone.pop()!
    fileUndone.push(step)
    app.session.setFiles([...step.before])
    app.tell(`Undone: ${step.label}`)
    return true
  }
  if (!fileUndone.length) return false
  const step = fileUndone.pop()!
  fileDone.push(step)
  lastTextSteps = app.history.can('undo')
  app.session.setFiles([...step.after])
  app.tell(`Redone: ${step.label}`)
  return true
}

export function mountAttachments(app: App) {
  if (mounted) return
  mounted = true
  style(css)

  const sheet = document.querySelector<HTMLElement>('.code-sheet')!

  /** Active blob URLs for thumbnails, revoked on re-render. */
  let thumbUrls: string[] = []
  let sections: HTMLElement[] = []
  /** As they were last shown, to see what came and went. */
  let shown: string[] | undefined

  const insertInto = (field: Field, name: string, at?: number) => {
    const area = document.querySelector<HTMLTextAreaElement>(`#${field} textarea`)!
    const pos = at ?? (area.selectionStart ?? area.value.length)
    const end = at ?? (area.selectionEnd ?? pos)
    const [snippet, caret] = snippetFor(field, name)
    replace(area, pos, end, snippet, pos + caret)
    if (at === undefined) app.layout.go(field, true)
    else area.focus()
    app.tell(`Inserted ${name} into ${field.toUpperCase()}`)
  }

  /** The text is already there. A copy of the picture flies to it, and where it lands, the text lights up. */
  const fly = (thumb: HTMLElement, area: HTMLTextAreaElement, name: string) => {
    const from = thumb.getBoundingClientRect()
    const before = area.selectionStart
    return () => requestAnimationFrame(() => {
      const end = area.selectionStart + 2 // The caret is between the quotes, see snippetFor().
      const boxes = boxesOf(area, before, end)
      if (!boxes.length || !area.value.slice(before, end).includes(name)) return
      const root = area.parentElement!
      const [{ left, top, right, bottom }] = boxes
      const copy = thumb.cloneNode() as HTMLElement
      copy.classList.add('file-flying')
      copy.style.cssText = `left: ${from.left}px; top: ${from.top}px`
      document.body.append(copy)
      const to = `${(left + right - from.left - from.right) / 2}px ${(top + bottom - from.top - from.bottom) / 2}px`
      const flight = copy.animate([{}, { translate: to, scale: 0.5 }], { duration: 300, easing: glide() })
      // Typing moves the text away under the light.
      let typed = false
      area.addEventListener('input', () => (typed = true), { once: true })
      flight.onfinish = () => {
        copy.remove()
        if (typed) return
        const at = root.getBoundingClientRect()
        const light = boxesOf(area, before, end).map((box) => {
          const mark = element('span', { className: 'file-landed', ariaHidden: 'true' })
          mark.style.cssText = `left: ${box.left - at.left}px; top: ${box.top - at.top}px; width: ${box.right - box.left}px; height: ${box.bottom - box.top}px`
          root.append(mark)
          mark.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], 650).onfinish = () => mark.remove()
          return mark
        })
        area.addEventListener('input', () => light.forEach((mark) => mark.remove()), { once: true })
      }
    })
  }

  const removeFile = (name: string) => {
    const before = [...(app.session.dot.files ?? [])]
    const after = before.filter((f) => f.name !== name)
    recordFileStep(app, before, after, `Removed ${name}`)
    app.session.setFiles(after)
    const stillUsed = app.session.dot.html.includes(name) || app.session.dot.css.includes(name)
    app.tell(stillUsed ? `Removed ${name}, still referenced in code` : `Removed ${name}`)
  }

  const render = () => {
    for (const url of thumbUrls) URL.revokeObjectURL(url)
    thumbUrls = []
    for (const el of sheet.querySelectorAll('.file-sec')) el.remove()
    const before = sections
    sections = []

    const files = app.session.dot.files ?? []
    for (const file of files) {
      // Never mint a same-origin `blob:` URL for SVG: opening it in a new tab would run scripts on the app origin.
      const url = file.type === 'image/svg+xml'
        ? toDataUrl(file)
        : URL.createObjectURL(new Blob([file.data], { type: file.type }))
      if (file.type !== 'image/svg+xml') thumbUrls.push(url)

      const sec = element('section', { className: 'file-sec', ariaLabel: file.name })
      sec.draggable = true
      sec.addEventListener('dragstart', (e) => {
        sec.toggleAttribute('data-dragging', true)
        e.dataTransfer!.effectAllowed = 'copy'
        e.dataTransfer!.setData(DRAG_TYPE, file.name)
        e.dataTransfer!.setData('text/plain', `<img src="${file.name}" alt="">`)
      })
      sec.addEventListener('dragend', () => {
        sec.removeAttribute('data-dragging')
        for (const el of document.querySelectorAll('[data-drop-target]')) el.removeAttribute('data-drop-target')
      })

      const thumb = element('img', { className: 'file-thumb', src: url, alt: '', draggable: false })
      const nameEl = element('span', { className: 'file-name' }, file.name)
      const sizeEl = element('span', { className: 'file-size' }, formatBytes(file.data.byteLength))

      const insertBtn = element('button', { type: 'button', className: 'file-action', ariaLabel: `Insert ${file.name} into HTML` }, 'Insert')
      insertBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        const flight = isStill() ? undefined : fly(thumb, document.querySelector('#html textarea')!, file.name)
        insertInto('html', file.name)
        flight?.()
      })

      const removeBtn = element('button', { type: 'button', className: 'file-action', ariaLabel: `Remove ${file.name}` }, 'Remove')
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        removeFile(file.name)
      })

      // Matches the dots list in palette.css: preview on the left, filename + actions in the middle, size on the right.
      const actions = element('div', { className: 'file-actions' }, insertBtn, removeBtn)
      const info = element('div', { className: 'file-info' }, nameEl, actions)
      const row = element('div', { className: 'file-row' }, thumb, info, sizeEl)
      sec.append(row)
      sheet.append(sec)
      sections.push(sec)
    }

    // Not when the dot opens.
    const names = files.map(({ name }) => name)
    if (shown) {
      names.forEach((name, i) => shown!.includes(name) || collapse(sections[i], true))
      shown.forEach((name, i) => {
        if (names.includes(name)) return
        const old = before[i]
        // Where it was: before the next one that is still there.
        const next = sections[names.findIndex((n) => shown!.indexOf(n) > i)]
        old.inert = true
        sheet.insertBefore(old, next ?? null)
        const moving = collapse(old)
        if (moving) moving.onfinish = () => old.remove()
        else old.remove()
      })
    }
    shown = names
  }

  // Wire drop targets on all four code editors for dragging an attached file from below.
  const fields: Field[] = ['html', 'css', 'js', 'md']
  for (const field of fields) {
    const sec = document.querySelector<HTMLElement>(`#${field}`)!
    const area = sec.querySelector<HTMLTextAreaElement>('textarea')!
    area.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types.includes(DRAG_TYPE)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
      sec.toggleAttribute('data-drop-target', true)
    })
    area.addEventListener('dragleave', () => sec.removeAttribute('data-drop-target'))
    area.addEventListener('drop', (e) => {
      const name = e.dataTransfer?.getData(DRAG_TYPE)
      if (!name || !app.session.dot.files?.some((f) => f.name === name)) return
      e.preventDefault()
      e.stopPropagation()
      sec.removeAttribute('data-drop-target')
      insertInto(field, name, area.selectionStart ?? area.value.length)
    })
  }

  /** Handles Ctrl/⌘ Z / Shift+Z when focus is outside an editor (e.g. after removing an attached file). */
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
    if (e.altKey || !(e.ctrlKey || e.metaKey)) return
    const key = e.key.toLowerCase()
    const action = key === 'z' ? (e.shiftKey ? 'redo' : 'undo') : key === 'y' && e.ctrlKey ? 'redo' : undefined
    if (!action) return
    if (moveFileHistory(app, action)) e.preventDefault()
  })

  addEventListener('file-undo', (e) => {
    const action = (e as CustomEvent<'undo' | 'redo'>).detail
    if (moveFileHistory(app, action)) e.preventDefault()
  })

  addEventListener('files', render)
  render()
}
