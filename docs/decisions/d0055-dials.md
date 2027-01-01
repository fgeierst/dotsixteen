# d0055 feat(knob): dials slide and turn, know their ends, and mark where they began

- **Status:** Accepted. Not yet tried on a real phone
- **Date:** 2027-01-01
- **Research:** [r0045](../research/r0045-dials.md)

## Context

The dials look as if they turn, but only added up how far the pointer went right and up. A full circle around one changed nothing. `opacity` went to 1.9 and below 0, a click did nothing, and there was no way back during a drag.

## Decision

- **Slide and turn.** A drag begins as a slide. Once its path bends around the middle, it is a turn, as if it had been one from the start. This holds for the time dial too.
- **Speed sets the step.** Slow moves go one by one, 4 px a step. Quick ones take up to eight times as much. Shift still means ten, and Alt a tenth. Not for names of colors, nor for the time.
- **Ends.** `opacity` stops at 0 and 1, and goes in steps of 0.05. In CSS, a width and others that cannot be negative stop at 0. The dial gives a little there.
- **The dot points at the value** for `opacity` and for degrees. For other numbers, it is back at the mark when the value is back.
- **A click is one step,** up on the right half and down on the left.
- **Escape takes back** a drag that still goes on. The dial stays.
- **A small stroke marks the first value,** the one from when it came on the dial. It stays there through several drags, until another value is clicked.

## Alternatives

- A ring around the dial, for the range or the way from the first value, and one around the time dial for its place in the history. Turned down by the user: only the stroke.
- A plus and a minus on the two halves: turned down by the user as well.
- The number itself as the handle, without a dial: in an editor, a drag over a number selects text.

The ring of dots around a color ([d0024](d0024-values.md)) stays: it shows the colors to come.

## Consequences

- Nothing on the dial shows that its halves can be clicked. Only its tooltip says so.
- After quick moves, the same way back does not always lead to the same value. The stroke and Escape help.
- The file that holds the dials grows by 1.3 kB, so its budget goes from 35,000 to 37,300. It loads a second after the start.
