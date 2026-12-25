/**
 * The highest number up to `high` that fits, if all below it fit too. For comparing texts: letter by letter
 * is slow until the browser has compiled the loop, which is after the first key presses. Compare slices with
 * `===`: `startsWith` gets very slow in Chromium once the code around it is optimized.
 */
export const most = (high: number, fits: (n: number) => boolean) => {
  let low = 0
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (fits(middle)) low = middle
    else high = middle - 1
  }
  return low
}
