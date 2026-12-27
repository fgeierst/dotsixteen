# d0061 docs(changelog): one line for each version

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

What was new was only in commits and tags, and cloud sessions cannot push tags.

## Decision

[CHANGELOG.md](../../CHANGELOG.md) has one very short line for each version, like a conventional commit. It is for whoever works on the project, and not shown in the app.

## Alternatives

- Tools such as Changie, see [r0021](../research/r0021-release.md): more than one line needs.

## Consequences

- Whoever raises the version writes the line, see [AGENTS.md](../../AGENTS.md).
