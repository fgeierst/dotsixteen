# d0012 feat(search): one search for commands, dots and their code

- **Status:** Accepted
- **Date:** 2026-12-23
- **Commits:** ad40ffb, 26e1116, 837b01d, bfea112

## Context

Commands and older dots needed one way in by keyboard.

## Decision

Ctrl/⌘ K searches both, by title and by code. `>` is for commands only. Opened again within 90 seconds, it is as you left it. The field has a visible label with its keys.

## Alternatives

- Titles only: ours are made up, such as “Brave otter”.
- A placeholder instead of the label: gone as soon as one types.

## Consequences

- The keys do not work while the focus is inside the result, which is a page of its own.
