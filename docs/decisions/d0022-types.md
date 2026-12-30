# d0022 feat(editor): a small type engine of our own

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** 4deeb76
- **Research:** [r0008](../research/r0008-servers.md)

## Context

TypeScript 7 as WebAssembly (14 MB download, 160 MB memory) cost far too much for a list of names.

## Decision

An engine that only answers “what does the thing before this dot have?”, with a table of the browser's types made from TypeScript's files. It is on for everyone and loads when the JS editor is focused.

## Alternatives

- TypeScript 6 or 7, also cut down: 230 kB to 13.6 MB.
- Tern: knew 73 of 132, 20 wrong.
- A Rust port: 3 MB. Worth another look if it gets much smaller.

## Consequences

- 63 kB, and it knows what TypeScript knows in our samples.
- Nothing about `JSON.parse()`, `fetch` or imports.
- New ways to infer a type are ours to write.
