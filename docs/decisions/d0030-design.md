# d0030 feat(design): a small set of colors, sizes and kinds of control

- **Status:** Accepted, without the bar beside the editor since 2026-12-26
- **Date:** 2026-12-25
- **Commits:** d5a6adc, 76d79a1, 83c2e77, 1731035, feac2a9

## Context

We counted 36 colors, 9 heights of controls and 17 types of button. Some focus rings had a contrast of 1.1:1.

## Decision

One file of tokens, `packages/dot/src/tokens.css`, for the app and the element: 3 sizes of text, 2 heights, 5 spaces, 4 durations. Gray is for the pointer, a solid fill for what is chosen, and a ring in ink for the focus. JavaScript is pink, errors are red, and orange is only for the logo.

## Alternatives

- An orange dot for the focus: 1.9:1.
- A dotted ring: misses WCAG 2.4.13.
- JavaScript in orange: too close to the color of errors.

## Consequences

- In the editors only the text cursor shows the focus, which is hard to find with low vision.
- No `:has()` and nothing that moves on the way of a key press, see [r0017](../research/r0017-inp.md).
