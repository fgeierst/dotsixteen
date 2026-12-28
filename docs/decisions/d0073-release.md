# d0073 build(release): preview each main commit and promote releases explicitly

- **Status:** Accepted; first production release through the workflow pending
- **Date:** 2026-12-28
- **Supersedes:** [d0049](d0049-versions.md) and the release trigger in [d0045](d0045-domain.md)

## Decision

Disco deploys pushes to `main` to `main.dotsixteen.de`. The dots show the short commit SHA; `/build-info.json` has the full SHA for verification. `dotsixteen.de` stays on Cloudflare and shows the release version. Each site builds for its own OAuth origin, so releases promote a source commit, not the Disco files. Both sites link to GitHub's `CHANGELOG.md`, which requires repository access while the repo is private.

GitHub runs type and browser checks for pull requests and `main`. Keep running the performance check on its own locally. Only an explicit request to release authorizes the **Cut release** workflow. Dispatching it deploys and publishes the release in the same run; pushes, tags and publishing a release by hand do not trigger a production deploy.

Disco provides the authoritative `DISCO_COMMIT` to the running container. The preview startup script records it in `/build-info.json`, the page and the service worker, even if Docker reused a build. The page shows the hash of the build it actually loaded, including offline. Production continues to display the package version.

## Cut a release

1. On a clean branch based on `main`, run `npm version minor --no-git-tag-version` (or `patch` for a fix). Add a short entry for that version to `CHANGELOG.md`. Commit and merge the version files and changelog after the checks pass.
2. Wait for Disco to deploy the release commit. Check `https://main.dotsixteen.de/build-info.json` for its full SHA and smoke-test the preview. If a newer push displaced the candidate before review, review the intended commit before releasing it.
3. Dispatch from `main`, using the full reviewed SHA and package version:

   ```sh
   gh workflow run release.yml --ref main -f commit=<full-sha> -f version=<version>
   ```

4. Check the **Cut release** run. It verifies ancestry, version and changelog, runs type and browser checks against the production build, and uploads that build to the existing Cloudflare Worker. Once the live SHA, version and OAuth metadata match, it publishes the GitHub release and tag. The same inputs can be retried after a failure. For an urgent rollback, select a previous deployment in Cloudflare; leave `main` and the release tags in place.

## One-time cutover

1. In Cloudflare, open **Workers & Pages → dotsixteen → Settings → Builds** and disconnect Git builds. Keep the Worker, active deployment and custom domain in place.
2. In GitHub's `production` environment, set the `CLOUDFLARE_ACCOUNT_ID` variable and store the Worker-scoped token from the Cloudflare **Builds → Create token** dialog in the `CLOUDFLARE_API_TOKEN` secret. Allow only the `main` branch to deploy to that environment.
3. Merge the workflow after disabling the old Git trigger. Confirm that a `main` push advances Disco while the Cloudflare deployment stays put. Use the next intentional release to verify the production path.
