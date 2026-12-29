# d0076 feat(editor): Enter takes a suggestion too

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

Only Tab took the selected suggestion. In VS Code, Enter does it too.

## Decision

While the list is open, Enter takes the selected suggestion, as Tab does.

## Alternatives

- Enter only after choosing with the arrow keys, or after Ctrl Space: then it never gets in the way of a new line.

## Consequences

- The list opens by itself after two letters. For a new line, press Escape first, or Shift Enter.
- That is also so if the word is finished, but others start with it.
