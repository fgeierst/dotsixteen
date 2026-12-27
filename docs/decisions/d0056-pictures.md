# d0056 feat(dots): the pictures run their scripts, and zoom in

- **Status:** Accepted
- **Date:** 2026-12-27
- **Commits:** 0d34625, b41a4e0, c77f9ff

## Context

Pictures of HTML and CSS alone showed nothing of the dots that a script makes.

## Decision

Each picture is the dot itself in a sandboxed iframe. Its scripts run on a clock of our own, which passes 1.5 seconds in a few ms and stops. Then it zooms in on what moves, changes or can be pressed.

## Alternatives

- Images: need storage, and have to be made again after each edit.

## Consequences

- Pictures cannot load data, so such dots show their empty state.
- 25 dots take 0.9 s instead of 0.26.
