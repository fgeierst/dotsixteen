# d0020 feat(editor): the data of the language servers, not their code

- **Status:** Accepted
- **Date:** 2026-12-24
- **Commits:** bd2de98, 99767c0
- **Research:** [r0008](../research/r0008-servers.md)

## Context

Suggestions missed values, pseudo-classes and at-rules.

## Decision

The build makes a table of names from Microsoft's HTML and CSS services. Words in the dot go on being suggested.

## Alternatives

- Running the services: 274 kB instead of 9, and no more names in the cases we tested.

## Consequences

- 17 of 17 cases, against 8 before and 14 with the servers.
- No descriptions, no hover, no checking of CSS. That would be the reason to run them after all.
