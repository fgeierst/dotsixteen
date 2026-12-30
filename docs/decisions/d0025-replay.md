# d0025 feat(replay): a play key that types the dot again

- **Status:** Accepted
- **Date:** 2026-12-25
- **Commits:** 6408863, dd6a7f7, b264793
- **Research:** [r0015](../research/r0015-replay-timer.md)

## Context

Undo already kept how a dot came about, but one could only turn through it by hand.

## Decision

A key next to the time knob. **It only shows the past, the knob goes there:** a replay works on copies and changes nothing that is saved. Undo keeps 10,000 steps for each dot, in `localStorage`. How it works: [REPLAY.md](../REPLAY.md).

## Alternatives

- A click on the knob: it undoes a step, the easiest undo on a phone.
- A key in the display: gone after 0.9 s.
- Giving the knob a spin: nobody would find it.
- Redo on a timer: see the research.
- IndexedDB: a write that begins as the page closes may not finish.

## Consequences

- The time knob stays free for undo.
- Steps have no times, so the speed is even.
- When storage is full, the dots edited longest ago lose their steps first.
