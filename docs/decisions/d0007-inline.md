# d0007 perf(app): one HTML file, a worker, and no WebAssembly

- **Status:** Accepted
- **Date:** 2026-12-22
- **Commits:** df3ea35, 1af6580
- **Research:** [r0003](../research/r0003-codec.md), [r0014](../research/r0014-startup.md)

## Context

Links have to be packed, and JS parsed, without blocking typing or the start.

## Decision

The JS and CSS of the start are inlined in `index.html`. A web worker packs and parses. Compression is the browser's own.

## Alternatives

- Brotli in WebAssembly: links 6 to 15% shorter, for a download of 563 kB.
- fflate, lz-string: no better than what the browser has.
- No worker: up to 65 ms blocked.

## Consequences

- The build needs a plugin of our own for the inlining.
