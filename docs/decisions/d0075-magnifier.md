# d0075 feat(a11y): answers where someone with a screen magnifier is looking

- **Status:** Accepted, not yet tried with ZoomText
- **Date:** 2026-12-29
- **Research:** [r0037](../research/r0037-magnifier.md)

## Context

At 4x, a sixteenth of the screen is in view. In 9 of 24 steps, what an action did was outside of that. The research has seven options, A to G.

## Decision

A to E, without F and G.

- **A, the chosen row of the search stays black under the pointer,** and **C, one column after Copy link:** both were on `main` already, C since the QR code went ([d0070](d0070-cut.md)).
- **B, the knob is close to its number:** at the end of the line, or 8 characters after the number if the line is longer. It stays there while it turns, unless a longer value needs the room.
- **D, the display says what undo and redo did,** in one line, until the next edit or for 8 seconds. Until now only screen readers were told.
- **E, a click on the red number shows the message at its line.** The cursor stays where it is. The panel is 24rem wide instead of 34, so that all of it fits in view.

## Alternatives

- F, a key that swaps code and result, and G, a narrow column of code: turned down by the user, reason not recorded.
- The knob always right beside the number: it would cover more of the line than needed.

## Consequences

- In a long line the knob covers what follows, such as the other numbers of a shadow, until one clicks elsewhere.
- By keyboard, the message is still reached through the heading ([d0028](d0028-errors.md)): the number is for the pointer alone.
- The result is still 163 to 308 px away while one types, which is what F was for.
