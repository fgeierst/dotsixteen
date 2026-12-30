# d0003 feat(app): keep a dot in its own link

- **Status:** Accepted
- **Date:** 2026-12-22
- **Commits:** df3ea35
- **Research:** [r0003](../research/r0003-codec.md)

## Context

Dots have to be saved and shared without a server.

## Decision

The code is packed with the browser's own deflate and put after the `#` of the address.

## Alternatives

- A query parameter: it is sent to the server.
- A compression library or WebAssembly: see the research.

## Consequences

- Links hold about 1 MB. Some chat and mail apps cut off long ones, so the app warns from 8 kB.
- Sites cannot see what a link shows, see [r0024](../research/r0024-social.md).
