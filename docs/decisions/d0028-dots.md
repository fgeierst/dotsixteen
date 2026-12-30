# d0028 feat(dots): delete without asking, and Fork

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** 837b01d, b0bd464, 68d2d0c

## Context

Dots could not be deleted, and copies were called “(copy)”.

## Decision

Dots are rows, everywhere. Delete works at once, with Undo in its place until the dots close. Copies are called forks, and the number in their title counts up.

## Alternatives

- Asking before deleting.
- A bin as an icon: the other actions are words.
- Pictures as tiles.

## Consequences

- Two forks can have the same title.
- A deleted dot that was open has no Undo; Back brings it back without its steps.
