# d0074 fix(a11y): keys of the knob and of the option list

- **Status:** Accepted. Changed by the user on the same day: Alt ↑ in the open list goes to the previous option, as Alt ↓ goes to the next, and only Escape or choosing closes it. Beside a value, Alt ↑ and ↓ move the line, see [d0077](d0077-alt-arrows.md)
- **Date:** 2026-12-29
- **Research:** [r0036](../research/r0036-value-keys.md)

## Context

By keyboard, undo inside the open list damaged the next line, and undo on the knob lost the focus. Escape and Enter did nothing on the knob, and Shift only worked in the code.

## Decision

- Alt ↑ and ↓ only turn the value that the caret is in or right beside, with its unit. Everywhere else they stay with the system: on a Mac, Option ↑ and ↓ go by paragraph.
- On the knob, Enter and Escape both keep the value and go back to the code. Undo goes back too. Home and End do nothing.
- Any edit below the open list closes it, undo included. Its keys are those of a select: several letters, Page Up and Down, and Alt ↑ to close.

## Alternatives

- Alt ↑ and ↓ for the next value anywhere in the line: fewer keys, but takes the Mac's own in every such line.
- Escape on the knob takes the turn back.

## Consequences

- Escape means two things: on the knob it keeps the value, in the list it takes back what was tried. Undo takes both back.
