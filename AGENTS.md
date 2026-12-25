# For agents

Before merging or pushing into `main`, run these on the exact code that goes in. All must pass; nothing on GitHub checks it.

```sh
npm run check    # types
npm test         # builds, then tests in Chromium
npm run perf     # builds, then checks the performance budgets
```

Run `npm run perf` on its own, after the others: anything else that uses the CPU skews its times.
