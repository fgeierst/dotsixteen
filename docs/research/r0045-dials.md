# r0045 feat(knob): what the dials do for hand and eye, and four kinds compared

- **Status:** Open: a recommendation, nothing is decided
- **Date:** 2027-01-01
- **Decisions:** [d0021](../decisions/d0021-line.md), [d0024](../decisions/d0024-values.md), [d0044](../decisions/d0044-value-keys.md), [d0049](../decisions/d0049-knob-edge.md)

## Question

The dials were built for a drag with the mouse, and [r0036](r0036-value-keys.md) looked at their keys. How do they do by hand, with mouse and thumb, and what would be better?

## Answer

Keep the dial, but let it do what it looks like: turn when one circles around it, stop at the ends of a value, and go one step at a tap.

## How

A script turned the dials of 0.47.0 (`245de64`), as built, in Chromium: 1280×800, and as an iPhone 15. Four kinds of dial were then built into a model, outside of the app, in which one can race them.
Not used: people, a real phone, Safari, Firefox.

## Found

| What was done | What came of it |
|:--|:--|
| A full clockwise circle around the dial, radius 18 px, from 240px | 240px. The dial adds up right and up, so a circle cancels itself out |
| Half a circle | 233px: less, though it was turned to the right |
| `opacity: 0.9`, 50 px to the right, or down | 1.9, or -0.1. The steps are 0.1, so 0.35 cannot be reached |
| To the right edge of the phone, from 240px | 263px. 200 px up from there: 303px |
| Escape while the dial is held | Nothing. Undo goes back, but the dial goes too |
| A click on the value dial | Nothing. On the time dial, it undoes |
| A tap on a number, and a second one | No keyboard. To type, one has to tap beside it |

## Kinds compared

- **Today:** slides. Fine with a mouse, but looks like something else.
- **Turns only:** honest, but 80 steps take almost three rounds.
- **The number itself, without a dial:** nothing extra to see. But a drag over a number selects text in an editor, and a finger covers the number.
- **Recommended:** slides, and turns once the path bends into a circle. Quick moves take bigger steps, values have ends, a tap on either half is one step, Escape goes back while it is held. A ring shows the range, or the way from the first value. The time dial gets a ring for its place in the history.

WCAG 2.5.7 asks for a way without dragging, with a single pointer. Typing the value is one, and the tap would be a more direct one.

## Open

- Slide and turn, or only one of them?
- Steps that grow with speed: the way back does not always lead to the same value.
- Steps of 0.05 for `opacity`.
- A ring around the time dial.
- How all of this feels on a real phone.

## Sources

- [Chrome DevTools](https://developer.chrome.com/blog/quickly-change-css-values): Shift is 10, Alt is 0.1, and the wheel works too.
- [Blender](https://docs.blender.org/manual/en/5.2/interface/controls/buttons/fields.html): drag a field, Ctrl snaps, Shift is finer, Escape cancels.
- [OBSlider](https://github.com/ole/OBSlider): finer with more distance from the slider.
- [Knobs on a touch table](https://hci.rwth-aachen.de/publications/voelker2015c.pdf), 20 people: 1.47 s and 1.06 overshoots with one finger on glass, 1.21 s and 0.60 with a real knob.
- [ios-haptics](https://unpkg.com/ios-haptics@3.1.1/README.md): its trick for haptics in Safari was closed in iOS 26.5, by its own account.
- [WCAG 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements)

These pages were read through summaries, not in full.
