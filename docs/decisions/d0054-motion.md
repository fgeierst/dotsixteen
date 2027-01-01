# d0054 feat(motion): surfaces glide, only what is touched springs, and nothing moves after a key

- **Status:** Accepted. Not yet tried on a real phone, or in Safari and Firefox
- **Date:** 2027-01-01

## Context

Every transition had been made for itself. The app should feel like a modern native one, and still be a tool for coding first. [r0044](../research/r0044-motion.md) measured how iOS moves, and compared three systems in a playground.

## Decision

1. **The last input decides.** After a key, no surface and no content moves, whether it opens, closes or changes: text, suggestions, results, errors, dialogs, rows, the page. A control that is itself turned by a key may move. `isStill()` in `transition.ts` is the one place that knows, and it goes by the last input and not by the focus: a field that has the focus looks the same after a click.
2. **Surfaces**, which are all dialogs and popovers but the dots, use **`--glide`**: no overshoot, 0.3 s, and 0.18 s for the small ones. They come from what opened them, or from the middle, do not fade in, and go in 0.13 s or at once.
3. **Content that changes its place**, such as rows, pictures and the code, uses `--glide` too, for 0.3 s. What leaves may fade for 0.13 s. The same action looks the same from every way in. Two steps one after the other are an exception, for a fork, and any input skips them.
4. **`--spring`**, with its overshoot, only for what is touched: keys, knob, switch.
5. **Feedback** may light up or fade for up to 0.65 s: the lamp, the check, an inserted tag. It moves nothing else and blocks nothing.
6. With reduced motion everything is there at once.

The theme keeps its iris of 0.5 s, but only after a click.

And for five places:

- **A dot is deleted:** its row shrinks and the others move up. Undo moves from the row to a line below the list, and goes back one by one. This changes [d0028](d0028-dots.md). For half a second no other row can be deleted, because the next **Delete** comes under the pointer.
- **An attachment is removed:** the same. It opens the gap again when it comes back.
- **Another dot:** its picture in the list grows to the result. A new dot comes from below. The name rolls in. The code of another dot stands still, so it can be read at once.

- **An image is inserted:** the tag is there at once, with the caret in it. A copy of the picture flies to it, and where it lands the tag lights up. Typing ends the light.
- **A fork from its row:** it is made at once. Then the row is seen twice, the original slides out from under it, and the number rolls in. After 0.4 s the fork opens as another dot does. From the search it opens without that: there is no row to double.

The dots themselves open as before.

The first version guessed the keyboard from `:focus-visible`, and only some surfaces followed the rules. A review for consistency on the same day found that, and led to the wording above.

A switch moves when it is touched, and does not wait for a server. **Public** says below that it is at work, and claims nothing before the answer. If the server refuses, it goes back, the dot is as it was, and the error is shown below it. Without a connection it stays where it was put, and the next sync makes up for it.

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
- The start grows by 130 bytes, so its budget goes from 24,600 to 24,900: the next dot has to begin in its first frame, and the last input has to be known from the start. Later files grow by 2.9 kB together. Against the version before, with a CPU 4x slower, no time changed beyond the noise: first paint 128 and 124 ms, the editors ready after 205 and 203 ms, typing 25 and 26 ms per key.
- Vite's build drops `allow-discrete` from the shorthand `transition`. So closing uses the single properties.
- Hiding the code shows its first frame about 9 ms later (44 to 53 ms, one round with a CPU 4x slower), because the code is a picture of its own now. With Ctrl/⌘ U it has no transition anymore.
