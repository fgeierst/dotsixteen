# d0060 perf(embed): one small file for `<dot-sixteen>`, and dots run when they are near view

- **Status:** Accepted
- **Date:** 2026-12-27
- **Commits:** 26ea52c, d30a1b1, ab04d8a, 274c929, 0d59669, b05667d
- **Research:** [r0028](../research/r0028-embed.md)

## Context

A `<dot-sixteen>` that nobody touched loaded 55 kB, in requests that waited for each other. A page can have many of them.

## Decision

One file of 15 kB. Colors come from one regular expression for each language, abbreviations from an Emmet of our own, and the types of rare objects load when an answer needs them. Dots far from view do not run, and `view="result"` has no editors.

## Alternatives

- The editor as a file of its own: saves 8 kB for results alone, but costs all others a round trip.
- Nothing until a dot is near view: its editors would be missing from the tab order.
- The Emmet library: more than twice the size.

## Consequences

- With 15 dots on a page, the first result shows after 516 ms instead of 968, with 3.4 MB of memory instead of 8.5.
- We maintain about 400 lines for Emmet. A few rare forms are gone.
- On paper, a dot that has not run shows only its code.
