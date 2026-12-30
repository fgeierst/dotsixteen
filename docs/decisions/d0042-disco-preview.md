# d0042 chore(deploy): try Disco at main.dotsixteen.de

- **Status:** Accepted
- **Date:** 2026-12-28

## Context

Cloudflare serves the app at `dotsixteen.de` and is authoritative for DNS. Netcup is the registrar. Before this change, `main.dotsixteen.de` inherited the Cloudflare wildcard and showed a Netcup placeholder.

## Decision

Try the build from `main` on the VPS with Disco at `main.dotsixteen.de`. Give that hostname its own Cloudflare DNS record. Keep the public app at `dotsixteen.de` on its existing Cloudflare deployment.

The first deployment was a manual upload of the static build from `b26ef14` to the `dotsixteen-main` Disco project. The project follows `main` in `fgeierst/dotsixteen` through the Disco GitHub App. Once the deployment files land on `main`, Disco builds the root `Dockerfile` on push. Caddy serves the built files and applies the headers that Cloudflare reads from `_headers`.

## Alternatives

Moving `dotsixteen.de` would change the production deployment immediately. A separate hostname lets us try the VPS first.

## Consequences

The two hostnames have separate browser storage and OAuth clients. The Disco build uses `VITE_SITE=https://main.dotsixteen.de` and `VITE_HOSTING="Hosted in EU"` when running `npm run build`. The hosting label is omitted when `VITE_HOSTING` is unset.
