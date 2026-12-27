# r0029 fix(a11y): an audit against WCAG 2.2 AA, BITV and EN 301 549

- **Status:** Done: what it found is fixed, a test with real screen readers is open
- **Date:** 2026-12-27
- **Decisions:** [d0018](../decisions/d0018-a11y-tests.md), [d0019](../decisions/d0019-announce.md), [d0026](../decisions/d0026-ctrl-m.md)

## Question

Does the app meet WCAG 2.2 AA and the web steps of EN 301 549?

## How

The five steps of WCAG-EM, with the test steps of BITV-Test, by Playwright in Chromium on 0.31.0: 17 states in both themes, 2 at random, 4 whole tasks.
Not used: a screen reader, Firefox, and an account that is logged in.

## Found

axe found nothing in any state. By hand, 5 of 55 criteria were not met, and one step of EN 301 549:

| | Before | Now |
|:--|:--|:--|
| 2.1.2 | How to leave an editor was only told to screen readers | Shown in its heading once Tab has indented |
| 4.1.2 | A slider without a range is 0 to 100: `641px` was read as 100, `-19px` as 0 | A range that holds the value, and the unit |
| 3.1.1 | The result was `lang="en"`, whatever `<html lang>` the dot had: the first `<html>` wins | The dot's own |
| 3.3.2 | The title had no visible label | “title” above it |
| 1.4.11 | Lines below values 1.96:1 and 2.04:1, the knob on light 1.41:1 | `--muted`, at least 6.7:1 |
| 11.7 | In high contrast, icons of `.ink` keys had the color of the key, and lines and marks of knobs were gone | System colors, borders, `forced-color-adjust` |

## Left as it is

- A dot without `<html lang>` counts as English, in the result and when saved: nothing else tells its language.
- The names of the languages in `<dot-sixteen>` are no headings: they label the editors, which have them in their names, and the level would depend on the page around.
- The divider is 12 pixels wide, but 24 at its arrow. Wider all along, it would cover the scroll bar or the dot.
