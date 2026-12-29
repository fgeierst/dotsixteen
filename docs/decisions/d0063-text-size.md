# d0063 feat(a11y): the text follows the phone, and all fits at 200%

- **Status:** Accepted, not yet tried on a real iPhone. The code has no size of its own any more since 2026-12-27, see [d0064](d0064-no-code-size.md)
- **Date:** 2026-12-27
- **Research:** [r0029](../research/r0029-text-size.md)

## Context

On phones at 200%, the title, the link key and more were gone. The text size that people set in their phone did nothing.

## Decision

- Below 19rem of width the bar has a second row, names wrap and keys stack.
- The text follows the setting of the phone: by `<meta name="text-scale">` in Chromium, and by the size of `-apple-system-body` on iPhones and iPads, up to 200%.
- The code has a size of its own, 100 to 200%, next to Theme.

## Alternatives

- Only page zoom, which WCAG accepts: people would have to zoom each site by hand.
- `font: -apple-system-body` as it is: 17px in place of 16px for everyone.
- Hiding the knob, or a bar that scrolls sideways.

## Consequences

- Queries for little room ask the container `page`, which is `#app`, and not the window: in a media query, rem ignores the font size of the root.
- On iPhones a new setting shows after the page has loaded again.
- One more setting.
