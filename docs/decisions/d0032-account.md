# d0032 feat(account): all dots in an AT Protocol account, after a login

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** c99efd2, 8e4b58d
- **Research:** [r0007](../research/r0007-lexicon.md)

## Context

Dots are only in one browser, and links to large ones are long. We still want no server.

## Decision

Whoever logs in keeps all dots in an account of their own. `localStorage` stays what the app works with. How it works: [ATPROTO.md](../ATPROTO.md).

## Alternatives

- Publishing dots one by one: built first, replaced the same day.
- Public or private for each dot: private ones would not sync.
- Matching by name: our made-up names collide.

## Consequences

- **All dots are public after a login**, and the login says so first.
- Logins end after at most two weeks, because there is no backend.
