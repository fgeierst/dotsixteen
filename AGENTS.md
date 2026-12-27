# For agents

Dots are code from strangers. Before you change how they run, how they talk to the app, or what the app does with their text, read [docs/SECURITY.md](docs/SECURITY.md). Never add `allow-same-origin` to their iframe.

Before merging or pushing into `main`, run these on the exact code that goes in. All must pass; nothing on GitHub checks it.

```sh
npm run check    # types
npm test         # builds, then tests in Chromium
npm run perf     # builds, then checks the performance budgets
```

Run `npm run perf` on its own, after the others: anything else that uses the CPU skews its times.

Every merge into `main` is a version. Raise it only then, not on a branch, so that branches do not take the same number:

1. Merge `origin/main` into your work, and run the checks above.
2. `npm version minor -m "Version %s: <what is new, in a few words for users>"`. It raises the number, commits it and tags the commit. The checks need not run again for that.
3. `git push origin HEAD:main`, and then `git push origin <tag>`. Cloud sessions may push no tags (403). The commit is enough then; say so to the user.

If the push to `main` is refused, it has moved on: take the version back with `git tag -d <tag>` and `git reset --hard HEAD~1`, and start again at 1. If a pull request was merged on GitHub, do step 2 and 3 on `main` after it.
