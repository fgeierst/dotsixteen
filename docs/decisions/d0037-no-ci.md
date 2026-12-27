# d0037 ci: no GitHub Actions, checks run before the merge

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** 825536b, 64dbc31

## Context

GitHub no longer started the jobs.

## Decision

The workflow is deleted. Whoever merges into `main` runs the checks first, as [AGENTS.md](../../AGENTS.md) says.

## Alternatives

- None recorded.

## Consequences

- Nothing on GitHub checks a push, and a push goes live, see [d0045](d0045-domain.md).
