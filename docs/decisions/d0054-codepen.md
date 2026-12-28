# d0054 feat(app): open a dot in CodePen

- **Status:** Superseded by [d0070](d0070-cut.md)
- **Date:** 2026-12-26
- **Commits:** f1f0a73

## Context

CodePen has what we leave out, such as a community.

## Decision

A command posts a copy to CodePen's [prefill form](https://blog.codepen.io/documentation/prefill/), in a new tab. Nothing is sent before that.

## Alternatives

- None recorded.

## Consequences

- One way only.
- Not tested against the real CodePen, which blocks automated browsers. If it fails, look at our `no-referrer` first.
