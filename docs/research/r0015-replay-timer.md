# r0015 feat(replay): redo on a timer, and view transitions

- **Status:** Done
- **Date:** 2026-12-25
- **Decisions:** [d0033](../decisions/d0033-replay.md)

## Why not just call redo on a timer

We tried that before building this, with a dot of 59 steps:

| Finding | What it means |
|:--|:--|
| One step every 40 ms: the script did not run once until the end. Every 100 ms or slower: 23 times | The pause before a script runs starts again with each edit, so the speed would decide what the result shows |
| A dot with one `alert` opened it 12 times | A replay must not repeat what acts on the outside world |
| One step every 400 ms: the link was saved 59 times | A replay would write old versions over the dot |
| Reloading in the middle: the text was safe, but **all steps were gone** | The saved steps belonged to another text than the link, so they were dropped |
| All 59 steps were announced | Too much for a screen reader |

One step took about 1 ms at full CPU speed, so speed is not a problem.

**Not fixed:** the steps also get lost without a replay, if you undo and reload before the save, within 300 ms. A replay avoids it by design.

## View transitions

They are used for the two jumps, where all of the code changes at once: it is wiped away from its end when a replay starts, and comes back the same way on Escape. Not for the steps:

- A transition shows a picture of the page while it runs, and a new one cuts off the one before. With a step every 250 ms, and letters in between, the code would never be seen typing.
- The result is an iframe, so from outside it is one picture. Inside, a transition would freeze the dot's own animations, and cut off transitions that the dot starts itself.
- Transitions of a single element, which would leave the rest of the page alone, are not in Baseline yet.
