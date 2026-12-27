# d0009 test(perf): speed budgets, and builds compared with each other

- **Status:** Accepted, also for files that load later since 2026-12-27, see [d0062](d0062-from-prompt.md)
- **Date:** 2026-12-22
- **Commits:** 1af6580, d124dfa

## Context

Speed should be guaranteed, not measured once.

## Decision

`bench/perf.mjs`, modeled on Zed's [`tooling/perf`](https://github.com/zed-industries/zed/tree/main/tooling/perf). `npm run perf` checks absolute budgets.

| Zed | Here |
|:--|:--|
| Tests marked `#[perf]` with an importance | Every metric is `critical` or `important` |
| Runs repeat until they pass a noise floor | Many rounds, a warm-up, and a 95% interval; a change inside it is "noise" |
| `perf-compare` of two runs | Two builds in one run, interleaved, so machine drift cancels out |
| Regressions "shouldn't be accepted without good reason" | `node bench/perf.mjs <new> <old> --gate` fails if a critical metric is 5% worse (important: 10%) and clear of the noise |
| `warn_if_gt` around slow code | A console warning for any real interaction over 100 ms (`packages/dot/src/slow.ts`) |

## Alternatives

- Comparing numbers of different runs or machines: they drift.

## Consequences

- Comparing a build with itself has to report "noise" on every row.
- A budget is only raised with a reason in the commit. They went up to 36,000 bytes and 70 ms on 25 December, and back down to 23,000 and 60 after [d0040](d0040-no-solid.md).
- Nothing on GitHub checks them, see [d0037](d0037-no-ci.md).
