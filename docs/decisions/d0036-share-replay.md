# d0036 feat(share): a replay is only shared if someone asks for it

- **Status:** Accepted
- **Date:** 2026-12-26
- **Commits:** 312055a, dcd686b, 225f95d
- **Research:** [r0018](../research/r0018-steps.md)

## Context

The steps show what was deleted, such as a password that was pasted by mistake, and records in an account are public.

## Decision

Off at first, with a switch for each dot, and one for all at the login. Everyone has their own history: a fork, and the first edit of someone else's dot, begin a new one. Links do not start a replay. How it works: [STEPS.md](../STEPS.md).

## Alternatives

- The steps in every link: built, and taken back.
- On by default in the account: the same (d768741).
- One switch for all dots only: no choice for a single one.

## Consequences

- What was copied before cannot be taken back.
- The dialog does not say that a replay shows deleted text; only the docs do.
