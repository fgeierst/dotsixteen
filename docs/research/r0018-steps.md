# r0018 perf(share): pack undo steps for a link

- **Status:** Done
- **Date:** 2026-12-26
- **Decisions:** [d0052](../decisions/d0052-share-replay.md)

Undo steps take about 12,000 characters for a session of 1,500, when some apps cut links off after 8,000. How small can they get? How the format works: [STEPS.md](../STEPS.md).

## How small

Ten simulated sessions, with 1,256 to 1,709 steps each for about 5 kB of code. Characters in a link, all ten added up:

| | Characters | |
|:--|--:|:--|
| As `localStorage` has them, JSON | 375,244 | not packed for a link |
| JSON, deflate | 120,208 | what links use for the code |
| JSON, Brotli 11 | 97,337 | |
| Only what git would keep, deflate | 84,201 | see [how it works](../STEPS.md#how-it-works) |
| **`steps.ts`** | **16,854** | 7 times smaller than deflate, about 7 bits for a step |

The code of these dots takes 26,774 characters, so with its steps a link gets about 60% longer.
10,000 steps, the most that undo keeps, took 10,673 characters.

**The sessions are made up:** `bench/steps/sessions.mjs` writes real code with the real keys and undo history of the editor, with typos, pauses, suggestions, pastes and changed numbers, as often as we guessed. Real people will differ. The model was tuned with other sessions than these, but by the same simulator.

## How fast

Unpacking gives the list that `history.steps()` gives. **So playing and turning the knob cost the same as before**: nothing is unpacked on the way. It happens once, before the first step:

| CPU 4x slower | Pack | Unpack |
|:--|--:|--:|
| A session of 1,500 steps | 0.1 s | 0.1 s |
| 10,000 steps | 0.6 s | 0.7 s |

That is too long for the main thread, so it runs in `worker.ts`. One 200,000-character deletion, near the limit, takes about 0.45 s at full speed.

## Try it

```sh
node bench/steps/run.mjs            # the sessions it was tuned with
node bench/steps/run.mjs --holdout  # those above
```
