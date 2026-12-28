# r0033 perf(ui): more CSS containment

- **Status:** Open: a recommendation, nothing is decided or built
- **Date:** 2026-12-28
- **Research:** [r0017](r0017-inp.md), [r0025](r0025-ideas.md)

## Question

`.code` is `contain: strict`, `.screen` is `layout paint`, and `<dot-sixteen>` has `content-visibility: auto`. What would more of it gain in the app?

## How

`node bench/contain.mjs dist` adds rules to the built page and sums up style, layout and paint from Chromium's trace. CPU 4x slower, medians of 8 rounds, 3 runs side by side. `same` adds nothing, so it shows the noise: up to 19%. The table is of 0.35.0. On 0.39.0, after the `:has()` of [r0032](r0032-web-components.md) was gone, `skip` was measured again in a 50 KB dot, and gains the same: typing in HTML -15%, Enter -16%, the divider -19%, typing in JS nothing.

- **areas:** `.preview, .sheet, .code-sheet { contain: strict }`, `.bar { contain: layout style }`
- **lines:** `contain: content` for the painted lines, their numbers, and each line
- **skip:** `.code { content-visibility: auto }`. Its height is set already, so nothing jumps.
- **dots:** the same for the rows of the dots, with 4.75rem until they show, and `contain: strict` for pictures

## Found

All in ms for a whole step (12 keys, 5 times Enter, 8 moves of the divider). Bold: clear of the noise.

| 50 KB dot | Now | same | areas | lines | skip | dots |
|:--|--:|--:|--:|--:|--:|--:|
| Start | 184 | 171 | 182 | 190 | 186 | 178 |
| Type in JS | 563 | 602 | 602 | 585 | 586 | 585 |
| Type in HTML | 372 | 357 | 375 | 367 | **295** | 365 |
| Enter in HTML | 604 | 602 | 605 | 615 | **531** | 615 |
| Drag the divider | 1171 | 1173 | 1211 | 1171 | **924** | 1159 |
| Scroll | 480 | 470 | 473 | 473 | 492 | 463 |
| Open the dots, 50 of them | 365 | 356 | 364 | 407 | 355 | **326** |
| Search the dots | 525 | 513 | 513 | 506 | 498 | **461** |

- **areas and lines gain nothing.** Their sizes are set by the grid, and `.code` is contained, so layout does not spread today.
- **skip helps only while a long editor is out of view:** about 6 ms less for each key in HTML, 15 for Enter and 30 for each move of the divider. In a small dot it gains nothing, and scrolling costs more: 72 in place of 57 ms for 12 turns of the wheel.
- **Typing in the long editor itself stays as slow.** That is the text of one `<textarea>`, which containment cannot split.
- **People would hardly notice the keys.** `npm run inp`, typing in CSS with 50 KB of JS: 40 in place of 32 ms, which is one step of how the browser rounds. For the dots until they show, all differences are noise.

## Does it break anything?

With skip and dots together, the tests of the editors, the views, axe, the embed and three of the fuzz tests passed, apart from up to three in `app.test.mjs`. That file alone, for each:

- **skip:** all 180 pass, as without it.
- **dots:** some fail now and then. They read titles with `innerText`, which is empty for a row that has not been rendered yet.

## Recommendation

Only `skip`, one line, if dragging the divider beside long code matters. Leave out the rest.

Not checked: Safari and Firefox, real phones, screen readers, find in page, and memory.
