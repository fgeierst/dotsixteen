# For agents

Dots are code from strangers. Before you change how they run, how they talk to the app, or what the app does with their text, read [docs/SECURITY.md](docs/SECURITY.md). Never add `allow-same-origin` to their iframe.

No `:has()` on anything that contains the editors, such as `section:has(…)`: each key press replaces lines in there, and the browser then checks it all again. In a long dot that cost 30 ms per key, and it has happened twice. A narrower selector does not help. Set an attribute from the script instead, as `data-leaving` in `keys.ts`. Around parts that typing does not change, `:has()` is fine. See [r0032](docs/research/r0032-web-components.md).

Before merging or pushing into `main`, run these on the exact code that goes in. All must pass; nothing on GitHub checks it.

```sh
npm run check    # types
npm test         # builds, then tests in Chromium
npm run perf     # builds, then checks the performance budgets
```

Run `npm run perf` on its own, after the others: anything else that uses the CPU skews its times.

Every merge into `main` is a version. Raise it only then, not on a branch, so that branches do not take the same number:

1. Merge `origin/main` into your work, and run the checks above.
2. Add a line for the new version on top of [CHANGELOG.md](CHANGELOG.md), very short and like a conventional commit, such as `feat(share): …`, and commit it.
3. `npm version minor -m "Version %s: <what is new, in a few words for users>"`. It raises the number, commits it and tags the commit. The checks need not run again for that.
4. `git push origin HEAD:main`, and then `git push origin <tag>`. Cloud sessions may push no tags (403). The commit is enough then; say so to the user.

If the push to `main` is refused, it has moved on: take the version back with `git tag -d <tag>` and `git reset --hard HEAD~2`, which also drops the line of the changelog, and start again at 1. If a pull request was merged on GitHub, do steps 2 to 4 on `main` after it.

## Decisions and research

Before you change how something works, look in [docs/README.md](docs/README.md) for why it is like that, and for what was already tried.
When the user decides between real alternatives, or you measure or research something worth keeping, write it down there as `d0001` or `r0001`, in the same branch. An idea that the user has not answered is not a decision.
