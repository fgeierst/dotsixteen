# r0027 chore(app): what to take from default-web-app-prompt

- **Status:** Done: 1 to 4 are built, without `frame-ancestors`, see [d0062](../decisions/d0062-from-prompt.md)
- **Date:** 2026-12-27

[default-web-app-prompt](https://github.com/PaulKinlan/default-web-app-prompt) is a start for apps with a server and many agents. Most of it does not fit. Worth taking:

1. **Missing files are cached for a year.** `apps/dotsixteen/public/_headers` marks all of `/assets/*` as `immutable`, also a 404. In a simulation, dots did not open after that, and the service worker was never installed.
2. **Budgets for files that load later**, not only for the start.
3. **A manifest**, to install the app. 23 bytes at the start.
4. **A document about security**, and perhaps `frame-ancestors 'none'` for the app.

Left out: a strict content security policy (dots inherit it, and it stopped the app), telemetry and health checks (need a server), and running only the tests that a change affects.
