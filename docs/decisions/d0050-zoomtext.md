# d0050 fix(a11y): suggestions and the ring of an editor, as seen through ZoomText

- **Status:** Accepted, not yet tried with ZoomText again
- **Date:** 2026-12-29
- **Research:** [r0037](../research/r0037-magnifier.md)

## Context

The user recorded the app through ZoomText at 3.5x. Two things went wrong:

- The suggestions went above the word and covered the code. ZoomText follows the chosen row, which was the one farthest from the word, so the typed text went out of view. They had opened above because all eight rows did not fit below, and browsers keep a place that worked, even once the list is short enough for the other side.
- ZoomText draws a frame around the text field that has the focus. The field was as wide as the sheet, and our ring stood 6px away from the lines, so the two crossed.

## Decision

- The suggestions stay below the word if three rows fit there, and scroll if there are more. Otherwise they go above, three rows high at most.
- The ring lies right around the field, and the field is as wide as the ring. The text stays where it was.

The user asked for both to be fixed. How was not discussed.

## Alternatives

- Above the word, the first suggestion at the bottom: near the word, but the arrow keys would go the wrong way.
- More room between the ring and the code, with a field as large: the lines, their numbers and the knob are all placed from the top of the field's box.

## Consequences

- In a low window one sees fewer suggestions at once.
- The ring is closer to the code than before, above and below.
- The lists of options for values open as before.
- In `<dot-sixteen>` the ring already was on the field.
