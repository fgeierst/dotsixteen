# d0054 feat(motion): surfaces glide, only what is touched springs, and nothing moves after a key

- **Status:** Accepted. Not yet tried on a real phone, or in Safari and Firefox
- **Date:** 2027-01-01

## Context

Every transition had been made for itself. The app should feel like a modern native one, and still be a tool for coding first. [r0044](../research/r0044-motion.md) measured how iOS moves, and compared three systems in a playground.

## Decision

1. **Nothing** moves that follows a key: text, suggestions, results, errors. Also dialogs and the dots, if a shortcut opens them.
2. **`--glide`**, a spring without overshoot and 0.3 s long, for surfaces. They come from the key that opened them, do not fade in, and go in 0.13 s.
3. **`--spring`**, with its overshoot, only for what is touched: keys, knob, switch.

And for three places:

- **A dot is deleted:** its row shrinks and the others move up. Undo moves from the row to a line below the list, and goes back one by one. This changes [d0028](d0028-dots.md). For half a second no other row can be deleted, because the next **Delete** comes under the pointer.
- **An attachment is removed:** the same. It opens the gap again when it comes back.
- **Another dot:** its picture in the list grows to the result. A new dot comes from below. The name rolls in. The code of another dot stands still, so it can be read at once.

The dots themselves open as before.

## How another dot arrives

Not as a view transition: opening a dot reloads the page, and a reload has none. The page that goes leaves the place of the picture in `sessionStorage`, and the next one begins there, with the result itself and not a picture of it. It works in every browser, takes no clicks, and does not hold back the first frame.

## Alternatives

- **Everything immediate:** the fastest, but nothing shows where a surface comes from.
- **Everything springy:** the most playful, but it takes time each time.
- **The row slides away and the gap stays, with Undo in it:** recommended, because nothing would come under the pointer. Turned down.
- **The dots in the colour of the bar, or as a black card:** to show more clearly that they are open. Turned down.

## Consequences

- The share dialog loses its fade, as [r0017](../research/r0017-inp.md) had found.
- Closing with a transition shows in Chromium only. Elsewhere it closes at once.
- The start grows by 174 bytes, so its budget goes from 24,600 to 24,800: the next dot has to begin in its first frame. Later files grow by 1.3 kB together. Against the version before, with a CPU 4x slower, nothing else changed beyond the noise: first paint 132 ms in both, typing 27 ms per key in both, the editors 211 instead of 209 ms.
- Vite's build drops `allow-discrete` from the shorthand `transition`. So closing uses the single properties.
- Hiding the code shows its first frame about 9 ms later (44 to 53 ms, one round with a CPU 4x slower), because the code is a picture of its own now. With Ctrl/⌘ U it has no transition anymore.
