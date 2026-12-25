// Finds what is painted in an editor: a number, a color, a value with options.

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
  const { line, start } = lineOf(area, lines, area.value.slice(0, caret).split('\n').length - 1 - Number(lines.dataset.first))
  return [...(line?.querySelectorAll<HTMLElement>(selector) ?? [])]
    .map((piece) => ({ piece, start: start + columnOf(piece) }))
    .find((p) => p.start <= caret && caret <= p.start + p.piece.textContent.length)
}
