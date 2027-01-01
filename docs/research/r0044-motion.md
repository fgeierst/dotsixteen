# r0044 feat(motion): how iOS moves, and a system of motion for the app

- **Status:** Open: the system is decided in [d0054](../decisions/d0054-motion.md), the dots, deleting and going to another dot are not
- **Date:** 2027-01-01

Four screen recordings of iOS (Mail and Notes), read frame by frame, mostly at 60 frames per second, so to about 17 ms. What moved was found in the pixels, and a spring fitted to it. A playground with all options exists outside of the repository.

## What iOS does

| | Measured |
|:--|:--|
| A page is pushed, and goes back | A spring without overshoot, response 0.27 and 0.29 s: half of the way after about 75 ms, 90% after 170 to 177 |
| The keyboard goes, and comes | The same, 0.28 and 0.21 s |
| A new mail | Grows out of its button and shrinks back into it. Overshoots by about 0.4% |
| A button | Grows by about a fifth while it is pressed |
| A note is removed from a list | It fades, and the rest moves up in about 350 ms |
| Typing in a search | The list of results is replaced from one frame to the next, without a transition |

## What we have

- `--spring` overshoots by 9%. As a spring of SwiftUI that is a bounce of about 0.39, and Apple advises caution above about 0.4. Good for the switch and the keys, much for a dialog.
- **The share dialog fades in again.** [r0017](r0017-inp.md) removed that because it could be read 26 to 46% sooner without. It came back with 8682e19 on 31 December, with `opacity: 0` in `@starting-style`.
- The dots opened as a circle from the logo for one day (59b5a23, reverted in ee09a65). The reason for the revert is not recorded.
- Dialogs and their backdrops close in one frame.

## Recommendation

1. **Nothing** moves that follows a key: text, suggestions, results, errors. Also dialogs and the dots, if a shortcut opens them.
2. **`--glide`**, a spring without overshoot and 0.3 s long, for surfaces. They come from the key that opened them, do not fade in, and go in 0.13 s.
3. **`--spring`** only for what is touched: keys, knob, switch.

Turned down in there: everything immediate (nothing shows where a surface comes from), and everything springy (takes time each time).

## The dots, deleting, and another dot

Asked for after the system was chosen. All of it is a recommendation, and a model in the playground.

| | Today | Recommended | Also in the playground |
|:--|:--|:--|:--|
| The dots open | In the colour of the editor, without motion, so it is hard to see that something opened | In the colour of the bar (`--case`), unrolling from it. A dimmed strip of code stays and closes them. The dots of the logo form an × | A black card, a drawer, unrolling only |
| A dot is deleted | The row is replaced by “Deleted … Undo” | The row slides away in 0.2 s, Undo lies beneath | The gap closes |
| An attachment is removed | It is gone in one frame | It shrinks in 0.13 s, the rest moves up in 0.3 s | It flies into the time knob |
| Another dot, or a new one | The page loads again | The thumbnail grows to the result. A new dot is an empty sheet from below | The result arrives, or is pushed |

- Motion alone does not help with the dots: it is over after 0.3 s, and a shortcut skips it. The colour has to do it. `--muted` on `--case` has a contrast of 5.09 in light and 8.35 in dark.
- The gap of a deleted dot should stay: if it closed, the next **Delete** would come under the pointer.
- Another dot is there 18 to 22 ms after the click, a new one after 22 (Chromium, not throttled, tiny dots, until the first contentful paint). Nobody sees that.
- **`location.reload()` runs no view transition**, a navigation does (Chromium). Opening a dot reloads, so it has to navigate first. [Across documents](https://caniuse.com/cross-document-view-transitions) they work in Chrome 126, Safari 18.2 and Firefox 162. Older ones just change at once.

## Limits of the platform

- Closing a `<dialog>` with a transition needs [`overlay`](https://web-platform-dx.github.io/web-features-explorer/features/overlay), which only Chromium has. Elsewhere it would close at once, which is fine.
- [Transitions of a single element](https://web-platform-dx.github.io/web-features-explorer/features/view-transitions-element-scoped/) are in Chromium 147 only. Those of the page keep clicks from it while they run, as the circle of the dots showed.

## Sources

- [Apple, Motion](https://developer.apple.com/design/human-interface-guidelines/motion.md): “generally avoid adding motion to UI interactions that occur frequently”
- [Notes on Animate with springs, WWDC23](https://wwdcnotes.com/documentation/wwdc23-10158-animate-with-springs/)
- [Emil Kowalski, You don’t need animations](https://emilkowal.ski/ui/you-dont-need-animations)

## Not checked

- What any of this costs in the app: `npm run perf` and `npm run inp` come with the first step that is built.
- How it feels on a real phone.
