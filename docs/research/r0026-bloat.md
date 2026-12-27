# r0026 chore(app): what could be cut

- **Status:** Open: a recommendation, nothing is decided
- **Date:** 2026-12-27

Which parts weigh the most for what they give? A review by three agents, as architect, UI and UX designer. There are no numbers about use.

It recommends to cut the replay, the account, the types in JS, the build for embeds, and benches and research that are settled. In a copy without them, types, build and the 331 tests that were left passed.

| | Now | Without them |
|:--|--:|--:|
| Lines | 20,246 | about 12,700 |
| The whole app (gz) | 234 kB | 148 kB |

- **The account** cannot just go: people would be left with 50 dots instead of 1,000. It needs a version that says goodbye.
- **Only the sharing of replays** would be a smaller cut: 1,057 lines, or about 500.
- **The knobs:** the reviewers did not agree.
