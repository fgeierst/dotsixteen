# r0025 perf(editor): ideas that did not pay off

- **Status:** Done
- **Date:** 2026-12-27
- **Decisions:** [d0057](../decisions/d0057-paint.md)

About 40 ideas were tried in December 2026, and 16 were kept. Those about loading are in [r0014](r0014-startup.md), those about the dots in [r0017](r0017-inp.md), and those about the pause before the result in [r0005](r0005-result.md). Besides:

- **In a 50 KB dot, most of a key press is the browser:** input 12 ms, layout 19, commit 16.
- **Highlighting that stops just below what is shown:** 1.11 to 0.40 ms per key in Node, but noise in the whole key press. Kept, as it is little code.
- **Playwright switches off paint holding and the back/forward cache**, so our benchmarks say nothing about either.

Not checked: a page that comes back from that cache may hold old text and write it over a newer version.
