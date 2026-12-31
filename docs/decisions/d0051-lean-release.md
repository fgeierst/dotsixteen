# d0051 build(release): tag-driven releases on GitHub Releases, without CHANGELOG.md

- **Status:** Accepted
- **Date:** 2026-12-31
- **Supersedes:** the version-bump commit and `CHANGELOG.md` parts of [d0043](d0043-release.md)

## Context

In [d0043](d0043-release.md), every release required a ceremony commit on `main` to bump `package.json` and update `CHANGELOG.md`, followed by waiting for Disco to deploy that new commit before dispatching **Cut release**. Meanwhile, `release.yml` published GitHub Releases with `--generate-notes`, which only lists merged PRs and missed direct commits such as JPEG and SVG attachments in `v0.47.0` (see [r0043](../research/r0043-lean-release.md)).

## Decision

Remove `CHANGELOG.md` and rely on GitHub Releases as the single release log. Both `main.dotsixteen.de` and `dotsixteen.de` link to `https://github.com/fgeierst/dotsixteen/releases`.

Keep **Cut release** (`workflow_dispatch` on `main`) so cloud agent sessions can still trigger releases and Cloudflare production is verified before the Git tag is pushed. Drop the version-bump commit on `main`:

1. Smoke-test the commit already live on `https://main.dotsixteen.de` and read its full SHA from `/build-info.json`.
2. Dispatch **Cut release** with that exact SHA and a semver bump (`minor` or `patch`, or an explicit `version` for retries or major jumps), plus optional `notes`:

   ```sh
   gh workflow run release.yml --ref main -f commit=<full-sha> -f bump=minor
   ```

3. The workflow resolves the next version from the latest `v*` tag, injects `VITE_APP_VERSION` into the production Vite build and `build-info.json`, runs type and browser tests, deploys to Cloudflare, verifies live `/build-info.json` and `/client-metadata.json`, and then pushes the annotated tag and publishes the GitHub Release.
4. When `notes` is omitted, the workflow runs `changelogithub` from the previous `v*` tag to the new tag so direct Conventional Commits are grouped and included. If a reverted experiment appears in the generated notes, edit the release body in GitHub or pass `-f notes="…"` at dispatch time.
5. Future npm publishing of `@dotsixteen/dot` will stay in lockstep with the app release version inside the same workflow (scaffolded and commented out in `.github/workflows/release.yml` until the package is made public).

## Alternatives

- **Elk-style local `bumpp` + tag-triggered workflow:** one local command, but cloud sessions cannot push tags ([r0021](../research/r0021-release.md)), and the tag would exist before Cloudflare deployment succeeds.
- **Keep `package.json` bump commits and only drop `CHANGELOG.md`:** still requires a prep commit on `main` and a second Disco deploy cycle for every release.

## Consequences

- Zero release-prep commits on `main`; the exact commit SHA reviewed on Disco is promoted to production.
- Git `v*` tags become the single authority for release versions; `package.json` version is only a local fallback when `VITE_APP_VERSION` is unset.
- Editing or fixing release notes happens directly in GitHub Releases without touching Git history.
