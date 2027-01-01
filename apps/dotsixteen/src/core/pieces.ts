// Finds what is painted in an editor: a number, a color, a value with options.

import { announce } from '@dotsixteen/dot/announce'
import { element } from './element'
import { shortcutsOn } from './shortcuts'

type Found = { piece: HTMLElement; start: number }

/** The painted line, and where it starts in the text. */
function lineOf(area: HTMLTextAreaElement, lines: HTMLElement, index: number) {
  const row = index + Number(lines.dataset.first)
  return { line: lines.children[index], start: area.value.split('\n', row).reduce((sum, l) => sum + l.length + 1, 0) }
}
const linesOf = (area: HTMLTextAreaElement) => area.parentElement!.querySelector<HTMLElement>('.code-lines')!

function columnOf(piece: Element) {
  const range = new Range()
  range.setStart(piece.closest('.code-lines > div')!, 0)
  range.setEndBefore(piece)
  return range.toString().length
}

/** Under the pointer, or close to it. */
export function pieceAt(area: HTMLTextAreaElement, { clientX: x, clientY: y }: MouseEvent, selector: string): Found | undefined {
  const lines = linesOf(area)
  const at = [...lines.children].findIndex((line) => y < line.getBoundingClientRect().bottom)
  const piece = [...(lines.children[at]?.querySelectorAll<HTMLElement>(selector) ?? [])]
    .find((p) => [...p.getClientRects()].some(({ left, right, top, bottom }) => x > left - 4 && x < right + 4 && y > top - 4 && y < bottom + 4))
  return piece && { piece, start: lineOf(area, lines, at).start + columnOf(piece) }
}

/** The one that the caret is in, or right beside. */
export function pieceAtCaret(area: HTMLTextAreaElement, selector: string, caret = area.selectionStart): Found | undefined {
  const lines = linesOf(area)
  let start = Number(lines.dataset.start)
  if (caret < start) return
  const text = area.value
  for (const line of lines.children) {
    const end = text.indexOf('\n', start)
    if (end < 0 || caret <= end) {
      for (const node of line.childNodes) {
        const stop = start + node.textContent!.length
        if (start <= caret && caret <= stop && node instanceof HTMLElement && node.matches(selector)) return { piece: node, start }
        if (stop > caret) return
        start = stop
      }
      return
    }
    start = end + 1
  }
}

/** Where a part of one line is on the screen: a box for each row it takes. Nothing if it is not painted. */
export function boxesOf(area: HTMLTextAreaElement, start: number, end: number) {
  const lines = linesOf(area)
  let at = Number(lines.dataset.start)
  const boxes: { left: number; top: number; right: number; bottom: number }[] = []
  for (const line of start < at ? [] : lines.children) {
    const length = line.textContent!.length
    if (start > at + length) {
      at += length + 1
      continue
    }
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
    const range = new Range()
    for (let node = walker.nextNode() as Text | null; node && at < end; at += node.length, node = walker.nextNode() as Text | null) {
      if (at + node.length <= start) continue
      range.setStart(node, Math.max(0, start - at))
      range.setEnd(node, Math.min(node.length, end - at))
      for (const { left, top, right, bottom } of range.getClientRects()) {
        const row = boxes.at(-1)
        if (row && Math.abs(row.top - top) < 4) row.right = right
        else boxes.push({ left, top, right, bottom })
      }
    }
    break
  }
  return boxes
}

/** The knob takes the number without its unit. */
export const numberOf = ({ textContent }: HTMLElement) => /^(?!0[xob][\da-f])([+-]?\d*\.?\d+)[a-z%]*$/i.exec(textContent)?.[1]

export function turnAtCaret(area: HTMLTextAreaElement) {
  const found = pieceAtCaret(area, '.number, .color')
  if (!found) return
  const color = found.piece.matches('.color')
  const text = color ? found.piece.textContent : numberOf(found.piece)
  if (text) return { ...found, text, color }
}

const TURN = 'Alt with Up or Down Arrow turns this value. Add Shift for ten steps.'
const OPTIONS = 'Alt with Up or Down Arrow opens the options for this value.'

/** Shows the shortcut before a value is opened, without adding a tab stop. */
export function addValueHints() {
  const sheet = document.querySelector<HTMLElement>('.code-sheet')!
  document.querySelector('#hint')!.after(
    element('p', { id: 'value-hint', hidden: true }, 'On a number or color, press Alt with Up or Down Arrow to turn it. Add Shift for ten steps.'),
    element('p', { id: 'options-hint', hidden: true }, 'On a value with options, press Alt with Up or Down Arrow to open the list.'),
  )
  let refresh: ((speak?: boolean) => void) | undefined
  for (const area of sheet.querySelectorAll<HTMLTextAreaElement>('section:not(#md) textarea')) {
    const section = area.closest('section')!
    const tip = section.querySelector<HTMLElement>('.tip')!
    const describe = () => area.setAttribute('aria-describedby', !shortcutsOn() ? 'hint' : section.id === 'js' ? 'hint value-hint' : 'hint value-hint options-hint')
    describe()
    addEventListener('shortcuts', describe)
    let marked: Found | undefined
    let kind: string | undefined
    const show = (speak = false) => {
      const active = shortcutsOn() && document.activeElement === area && !area.readOnly && area.selectionStart === area.selectionEnd
      const turn = active ? turnAtCaret(area) : undefined
      const option = active && !turn ? pieceAtCaret(area, '.option') : undefined
      const next = turn ?? option
      const hint = turn ? 'Alt ↑↓ turns, Shift ×10' : option ? 'Alt ↑↓ opens options' : undefined
      if (kind !== hint) {
        if (hint) tip.dataset.valueTip = hint
        else delete tip.dataset.valueTip
      }
      const entered = next && (kind !== hint || marked?.start !== next.start)
      marked = next
      kind = hint
      if (speak && entered) announce(turn ? TURN : OPTIONS)
    }
    area.addEventListener('focus', () => {
      refresh = show
      show(true)
    })
    area.addEventListener('blur', () => {
      refresh = undefined
      show()
    })
    area.addEventListener('selectionchange', () => show(true))
    // After the editor has repainted. Typing and turning already have their own feedback.
    area.addEventListener('input', () => show())
    if (document.activeElement === area) refresh = show
  }
  sheet.addEventListener('scroll', () => refresh?.())
  addEventListener('repaint', () => refresh?.(true))
}
