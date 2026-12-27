# d0001 feat(app): a small, measured playground without a server

- **Status:** Accepted
- **Date:** 2026-12-22
- **Commits:** df3ea35, 638c850

## Context

CodePen is good, but has grown too much. We wanted something very simple where speed, real and perceived, and accessibility come first.

## Decision

Edit HTML, CSS and JS in the browser with a live result, and nothing on a server. It is a research prototype: how far does the platform itself get us, and what does each step cost?

## Alternatives

- A server and a dashboard, as CodePen has: put off.

## Consequences

- Speed budgets have a say in every feature, see [d0009](d0009-budgets.md).
