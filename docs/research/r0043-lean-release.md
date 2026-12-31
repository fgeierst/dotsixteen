# r0043 build(release): lean release options without CHANGELOG.md

- **Status:** Done: Option A built in [d0051](../decisions/d0051-lean-release.md)
- **Date:** 2026-12-31

## Context

In [d0043](../decisions/d0043-release.md), cutting a release took a prep branch to bump `package.json` and edit `CHANGELOG.md`, a merge to `main`, a second Disco deploy, and then a `workflow_dispatch` run. Meanwhile, GitHub's `--generate-notes` only lists merged PRs, so direct commits to `main` (such as JPEG and SVG attachments in `v0.47.0`) were missing from the GitHub Release.

Elk's workflow (`r0041`) avoids a checked-in changelog by running `bumpp` locally and generating GitHub Release notes from Conventional Commits with `changelogithub` on `v*` tag pushes. That pattern does not transfer directly to `.16` because cloud agent sessions cannot push tags ([r0021](r0021-release.md)), `.16` commits directly to `main` (including reverted experiments), and production must be verified on Cloudflare before the tag is created.

## Options compared

All three options delete `CHANGELOG.md` and point the in-app link (`apps/dotsixteen/src/core/palette.ts`) to GitHub Releases.

| Dimension | Current (`d0043`) | Option A: Tag-driven dispatch | Option B: Elk-style `bumpp` | Option C: Slim `d0043` |
|:--|:--|:--|:--|:--|
| Prep commit on `main` | `package.json` + changelog | None — promote exact reviewed SHA | `bumpp` commits `package.json` | `package.json` only |
| Disco SHA equals released SHA | Only after re-review | Yes | No (new bump SHA) | No (new bump SHA) |
| Works from cloud sessions | Yes | Yes | No (proxy blocks tag push) | Yes |
| Tag created only after Cloudflare live check | Yes | Yes | No (tag precedes deploy) | Yes |
| Includes direct commits in notes | No (`--generate-notes`) | Yes (`changelogithub` or `notes` input) | Yes (`changelogithub`) | Yes (`changelogithub` or `notes` input) |
| `package.json` version | Bumped per release | Local fallback; `v*` tags are truth | Bumped per release | Bumped per release |

## Notes generation and npm publishing

- **`changelogithub` vs. `--generate-notes`:** `changelogithub` reads Conventional Commits (`feat`, `fix`, `perf`) directly from Git history between tags, groups by scope, includes direct commits, and appends a compare link. Reverted experiments can be trimmed by passing `-f notes="…"` at dispatch time or editing the GitHub Release in the browser.
- **Future `@dotsixteen/dot` npm publishing:** Not bumping `package.json` on `main` does not block npm. `npm publish` reads `packages/dot/package.json` only from the temporary CI checkout, so the workflow can run `npm version "$RELEASE_VERSION" --no-git-tag-version -w @dotsixteen/dot` right before `npm publish -w @dotsixteen/dot --access public --provenance` to keep `@dotsixteen/dot` in lockstep with app releases.

## Recommendation

Option A: inject `VITE_APP_VERSION` in `vite.config.ts`, resolve the next version from the latest `v*` tag in `.github/workflows/release.yml`, verify Cloudflare before tagging, publish notes with `changelogithub` (with an optional `notes` override), and scaffold the lockstep `@dotsixteen/dot` npm publish step commented out until the package goes public.
