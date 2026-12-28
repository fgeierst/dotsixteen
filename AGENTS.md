# For agents

Dots are code from strangers. Before you change how they run, how they talk to the app, or what the app does with their text, read [docs/SECURITY.md](docs/SECURITY.md). Never add `allow-same-origin` to their iframe.

No `:has()` on anything that contains the editors, such as `section:has(…)`: each key press replaces lines in there, and the browser then checks it all again. In a long dot that cost 30 ms per key, and it has happened twice. A narrower selector does not help. Set an attribute from the script instead, as `data-leaving` in `keys.ts`. Around parts that typing does not change, `:has()` is fine. See [r0032](docs/research/r0032-web-components.md).

Before merging or pushing into `main`, run these on the exact code that goes in. All must pass. GitHub also runs the first two checks on pull requests and `main`.

```sh
npm run check    # types
npm test         # builds, then tests in Chromium
npm run perf     # builds, then checks the performance budgets
```

Run `npm run perf` on its own, after the others: anything else that uses the CPU skews its times.

Merging to `main` deploys the Disco preview at `main.dotsixteen.de`. Verify the deployed commit there. Do not bump the version or tag routine merges.

Only an explicit request to release authorizes deployment to `dotsixteen.de`. Follow [the release procedure](docs/decisions/d0073-release.md): prepare and review the release commit on the preview, dispatch **Cut release** with its exact SHA, and verify production. GitHub creates the tag; agents do not need Cloudflare credentials or permission to push tags.

## Decisions and research

Before you change how something works, look in [docs/README.md](docs/README.md) for why it is like that, and for what was already tried.
When the user decides between real alternatives, or you measure or research something worth keeping, write it down there as `d0001` or `r0001`, in the same branch. An idea that the user has not answered is not a decision.
