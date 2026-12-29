# d0062 feat(app): survive a 404, budgets for every file, a manifest, and the rules for security

- **Status:** Accepted
- **Date:** 2026-12-27
- **Commits:** f164f21
- **Research:** [r0027](../research/r0027-webapp-prompt.md)

## Context

Four gaps turned up while comparing the app with a prompt for new web apps.

## Decision

1. `/assets` and `/embed/assets` are cached for a day, and not for a year and `immutable`. `_headers` goes by the address, so a file that is missing for a moment during a deployment gets the same header with its 404, and browsers went on without it. The service worker also asks the server for each file it installs.
2. `npm run perf` has a budget for each file that loads later, and fails for one without.
3. A manifest with icons, so that browsers can install the app.
4. [SECURITY.md](../SECURITY.md): what keeps dots away from the app, and has to stay so.

## Alternatives

- A Worker that answers for missing files without a header for the cache: the app has only static files.
- `frame-ancestors 'none'`: works, but breaks pages that show an ordinary link to a dot in a frame.

## Consequences

- Pages with `<dot-sixteen>` ask again for its files after a day. The app does not, as the service worker keeps them.
- If the file with the dots is missing on a first visit, they may not open for up to a day: the service worker starts from there.
- `icon.png` is the logo from `icon.svg` with more space around it, for the round icons of Android. Whoever changes the logo changes both.
