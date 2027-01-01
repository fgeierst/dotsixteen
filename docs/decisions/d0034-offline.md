# d0034 feat(app): a service worker that answers from its cache first

- **Status:** Accepted, installable since 2026-12-27, see [r0027](../research/r0027-webapp-prompt.md). Since 2027-01-01 each version has a cache of its own, see [d0053](d0053-version-caches.md)
- **Date:** 2026-12-26
- **Commits:** f4bc3ef
- **Research:** [r0014](../research/r0014-startup.md)

## Context

The app needs no server, so it should not need a connection either.

## Decision

The worker answers with the page it has kept, and looks for a new one after that. It starts a second after the first visit and fetches all files, about 200 kB.

## Alternatives

- Asking the server first: slower on every visit.
- Letting the browser answer without starting the worker (Static Routing API): paints no sooner, and old files would stay.

## Consequences

- A downloaded version waits while a tab is using the app. **Update**, next to the version or commit, saves the current dot, activates the downloaded worker and reloads that tab. If all app tabs close, the browser activates the update for the next visit.
- Files of the old version stay until no page is open that may load them.
- **To get rid of it**, deploy a `sw.js` that calls `registration.unregister()`. Without the file, browsers go on with the last one.
- Not installable: there is no manifest.
