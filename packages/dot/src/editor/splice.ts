type Splice<Result> = (area: HTMLTextAreaElement, start: number, end: number, text: string) => Result

/** A faster way, which comes after the start, see type.ts. It says whether it worked. */
export const typing: { type?: Splice<boolean> } = {}

/** Replaces [start, end), and leaves the caret after it. Without an event. */
export const splice: Splice<unknown> = (area, start, end, text) => typing.type?.(area, start, end, text) || area.setRangeText(text, start, end, 'end')
