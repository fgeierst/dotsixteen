# d0058 feat(share): the author's browser makes the image for social cards

- **Status:** Accepted, not built
- **Date:** 2026-12-27
- **Commits:** 6c901c9, 1d5e909
- **Research:** [r0024](../research/r0024-social.md)

## Context

A link to a dot shows no title and no image when it is posted.

## Decision

On Copy link the browser draws the dot, the account keeps the image, and a small Worker hands it to the sites that ask.

## Alternatives

- Screenshots by a browser on a server: exact, also for dots that are published already, but needs time, limits and code on the server. Could fill in later for photos and web fonts.

## Consequences

- Only for dots in an account.
- A new permission, so everyone has to log in again.
- Images of other sites and web fonts are missing.
