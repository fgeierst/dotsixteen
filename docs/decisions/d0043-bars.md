# d0043 feat(ui): the browser's bars get the color of the app

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** 6bb8c30
- **Research:** [r0010](../research/r0010-ios.md)

## Context

The bars of a mobile browser take a color from the page.

## Decision

That of the app. Only a tab with nothing but the result gives them the background of the dot.

## Alternatives

- The background of the dot: built the same day (6a2c431), and replaced.

## Consequences

- Safari decides by itself, and may ignore it.
