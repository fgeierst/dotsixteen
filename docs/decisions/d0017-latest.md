# d0017 fix(history): Back and Forward open a dot as it is now

- **Status:** Accepted
- **Date:** 2026-12-23
- **Commits:** 755701c

## Context

An older entry of the history showed old code, and the next edit wrote it over the newer version.

## Decision

The app opens whichever is newer, the link or the stored copy.

## Alternatives

- Always the stored copy: out of date when storage was full.

## Consequences

- The history of the tab no longer steps through the versions of a dot. Undo does that.
