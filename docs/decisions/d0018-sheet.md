# d0018 feat(ui): one sheet of code beside its result

- **Status:** Accepted
- **Date:** 2026-12-23
- **Commits:** f8d755e

## Context

At first there were three panes at the left and the result at the right, like CodePen. We wanted to get away from a clone.

## Decision

HTML, CSS and JS are one page with headings, beside the result or below it. Drawn from three flows: try an idea, show it to someone, pick it up again.

## Alternatives

- The panes ([d0001](d0001-playground.md) began with them, 867f7c4).
- The look of shadcn.
- “Color fields”: kept as an example of what we do not want.
- Floating windows, or code first.

## Consequences

- No panes to manage. What it looks like changed with [d0021](d0021-line.md).
