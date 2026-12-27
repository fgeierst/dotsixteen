# d0045 chore(deploy): dotsixteen.de, deployed by Cloudflare

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** 44d8552, 6e3ca72

## Context

A lexicon cannot change its domain, so that had to be settled before there were records.

## Decision

The lexicon is `de.dotsixteen.dot`, and the app is at dotsixteen.de. Cloudflare deploys what is pushed to `main`.

## Alternatives

- A name after the address at workers.dev: tied to the old name of the project.
- Redirecting the old address: would lock people out of the dots in its storage.

## Consequences

- Never change the name of the lexicon while there are dots under it.
- Merging is releasing.
