# r0016 test: where the time of the tests goes

- **Status:** Done
- **Date:** 2026-12-25
- **Decisions:** [d0038](../decisions/d0038-tests.md)

The tests are `node --test`, with Playwright as a library.

- **With the checks for accessibility** they went from 58 to 227 s on GitHub. Nested `describe` groups inherit `concurrency: 4`, so about 10 browser tests competed for the processor.
- **On 4 cores** the processor is 95% busy, so running more at once does not help.
- **What helped:** axe opens each view once and then switches between the colors, random cases are grouped, and V8 runs without its optimizer. 107 to 85 s, with 412 to 318 s of processor time.
- **What did not:** flags for the GPU, using pages again, and skipping animations. They gained little or broke tests.
- **Vitest** runs in the same Chromium, and does not suit tests with reloads, history and several tabs. Playwright Test would bring one limit for all workers, but needs a port.
