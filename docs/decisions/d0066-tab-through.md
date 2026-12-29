# d0066 feat(a11y): Tab goes through the editors until something is typed

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

Tab indents, and Escape and then Tab leaves an editor. That held for one move only: on the way through, each of the four editors needed its own Escape.

## Decision

- An editor that is reached with Tab lets Tab and Shift Tab go on. A ring shows it, and the hint in its heading goes away.
- The first text that is typed ends that: the ring goes, Tab indents, and Escape is the way out again.
- After a click, a skip link or an arrow key into an editor, Tab indents at once.

## Consequences

- To indent the first line after coming by Tab, one has to type something first.
