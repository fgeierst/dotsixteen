# d0010 feat(storage): the last 50 dots stay in the browser

- **Status:** Accepted
- **Date:** 2026-12-22
- **Commits:** 79ceed6, 0f64cc9, 2e03346, 2b1e16e

## Context

With links alone there is no way back to earlier work.

## Decision

Dots that were edited are kept in `localStorage`, the last 50. The link stays the real copy. New versions must go on reading what older ones stored.

## Alternatives

- A server with a dashboard: put off, see [d0001](d0001-playground.md).

## Consequences

- Every change of the format needs a reader for the old one, and a test with a sample.
- Links and storage from when dots were still called pens were dropped, as nobody used them yet.
