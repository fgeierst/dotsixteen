// Without imports, so that test/fuzz-format.test.mjs can run it in Node.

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
