# d0030 feat(knob): turn colors, and list the options of values

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** 33fa986, c7ec45b, 163a7cb, 34aa5d7

## Context

Numbers had a knob, other values had to be typed.

## Decision

Colors get a knob in a ring of dots with the colors to come. Values with a fixed set, such as `flex`, get a list. No value is shown, because the result shows it.

## Alternatives

- The color in the middle of the knob, or its number.
- Two rings, also for lightness: 88 px instead of 56.
- A knob for options too: a list says what there is.

## Consequences

- Only the hue can be turned, or the lightness of grays.
- Not for shorthands such as `border: 1px solid`.
