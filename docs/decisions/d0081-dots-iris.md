# d0081 feat(dots): the dots open and close as a circle from the logo

- **Status:** Accepted
- **Date:** 2026-12-29
- **Research:** [r0017](../research/r0017-inp.md)

## Context

A new theme opens like an eye. The user wanted the same for the dots, when they open and when they close, from where the logo is.

## Decision

The dots open with the keyframes of the theme. On closing, a hole opens in them from the same place, so that it is the page that opens. It is CSS on the dialog alone, in `palette.css`: the key to close is already placed over the logo there, and the circle begins in its middle. Where no logo is in sight, it begins in the corner, as for a theme.

## Alternatives

- A view transition of the whole page, as for the theme. We built it. For as long as it runs, the browser gives no click to anything on the page: for half a second no dot could be opened, and after closing the code could not be clicked. With `animate()` on its picture, Chromium 159 also crashed the tab when another transition began meanwhile.
- On closing, the circle shrinks into the logo: not what the theme does.

## Consequences

- What is in sight can be clicked at once. On closing, all of the page can, also where the dots still show.
- [d0057](d0057-paint.md) wanted nothing to fade in. Nothing does, but what is far from the logo can be read later than before.
- After closing, the rows stay for half a second as a picture, `inert`.
