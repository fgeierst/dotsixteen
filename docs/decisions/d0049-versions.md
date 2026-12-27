# d0049 build(release): each merge into main is a minor version

- **Status:** Accepted, with a changelog in the repository since 2026-12-27, see [d0061](d0061-changelog.md)
- **Date:** 2026-12-26
- **Commits:** e3ba9d1, 5562909
- **Research:** [r0021](../research/r0021-release.md)

## Context

One should see which version runs.

## Decision

`npm version minor` with every merge, shown at the end of the dots. No patch numbers, and no changelog in the app.

## Alternatives

- The date as the version.
- A version only when someone asks for it.
- A changelog for users, written by hand: dropped for something simpler.

## Consequences

- Branches must not raise the number, or two take the same.
- Cloud sessions cannot push tags, so there the commit marks the version.
