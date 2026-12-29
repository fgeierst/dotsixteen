# d0081 feat(editor): a dot in its color before each color value

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

A value like `#1e2021` does not tell its color. The user wanted a dot at its left, a bit smaller than the text, that changes while the color is turned.

## Decision

Each color in CSS has a dot, also in a `style` of the HTML: names, `#abc`, and functions such as `rgb()` and `color-mix()`. It lies in the space before the value, because the painted text has to stay under the text that one types into. A thin line around it shows it on any ground, and squares show through what is not opaque.

## Alternatives

- Room of its own for the dot: the text field cannot have it, so the cursor would be beside its letter.

## Consequences

- Without a space before it, as in `(red`, the dot is smaller and above the first letter.
- No dot for a color that has a variable in it or goes over several lines, nor for `light-dark()`, `currentcolor`, and colors in JS and in attributes such as `fill="red"`.
- None in high contrast: the browser puts a ground behind the text, which would cover most of them.
