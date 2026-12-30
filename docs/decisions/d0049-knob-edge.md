# d0049 feat(knob): an edge like that of the keys, in place of the border

- **Status:** Accepted. Since the same day the knob is yellow in all languages, and no longer in the color of its own
- **Date:** 2026-12-29

## Context

On light ground, the lamp colors of the value knob had a contrast of 1.4:1 to 2:1. WCAG 1.4.11 asks for 3:1 for what one needs to see a control, so the knob had a thin gray border (6.7:1). The user wanted it without, and with a shadow like the buttons. In dark, the colors have 6.6:1 or more by themselves.

## Decision

The knob keeps its bright color and gets an edge of 3px at the bottom, in a darker tone of the same color, with 4.5:1. In dark, the edge is black, as that of the keys. In high contrast the border stays.

## Alternatives

- A soft shadow: 2.4:1 at best.
- A darker color for the whole knob: 3.2:1 all around, but yellow becomes brown.
- A black knob with a colored dot and edge: 15.9:1 all around, but looks quite different.

## Consequences

- At the top, the knob has less than 3:1. We read WCAG so that an edge on one side is enough, as for a text field with only a line below. A strict audit may see that differently.
