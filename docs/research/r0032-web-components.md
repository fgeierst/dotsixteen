# r0032 refactor(ui): web components, with and without shadow DOM

- **Status:** Done: nothing to gain in the app. The slow `:has()` that this found is fixed
- **Date:** 2026-12-28
- **Decisions:** [d0027](../decisions/d0027-package.md), [d0029](../decisions/d0029-no-solid.md)

`<dot-sixteen>` is a web component with a shadow root already. Would the app gain something from them too? Tried on the four editors, which fit best: they are used more than once, and stand on their own. Version 0.35.0, Chromium, CPU slowed down 4x. The prototypes are not kept.

| | Now | `<code-editor>` | With a shadow root |
|:--|--:|--:|--:|
| Startup bytes (gz) | 22,835 | +60 | +436, and over the budget of 23,000 |
| First paint, editors ready, result painted | | noise | noise |
| Typing in a 50 KB dot, per key | 107 to 114 ms | noise | **65 to 69 ms** |
| Files changed, lines added | | 4, 19 | 24, 154 |
| Tests | 474 pass | 474 pass | see below |

58 to 61 rounds for the startup, only 3 to 4 for typing.

- **Without a shadow root it is another name for `createEditor()`.** The markup is there once, and nothing comes and goes, so there is nothing for a lifecycle to do.
- **The faster typing does not need a shadow root.** `section:has([data-leaving])` in `app.css`, new in 0.35.0 (a01db93), has the browser check the styles of the lines after each key press: 31 to 33 ms of it. A shadow root hides the lines from that. With the attribute set on the section, and no `:has()`, it takes 63 ms, the same as with a shadow root. A narrower `:has(> div > .code > [data-leaving])` does not help.
- **A shadow root is in the way of the app.** The knob, the options, the errors, the replay and the keyboard help all work on the lines and the `<textarea>`. Each needs another way to the focus, to the target of an event, to its styles and to its anchors. In the prototype the focus was lost after choosing an option, and on a phone the suggestions lost their place above the keyboard. The tests look into the editors too, and would have to change.

## `<dot-sixteen>` without its shadow root

Keep it. The other way round, with its styles nested in `dot-sixteen { … }`:

- With the stylesheets of Bootstrap, Pico and Water.css, 2 to 7 of 38 elements got other styles, but it looked the same. In GitHub's stylesheet for Markdown the headings of the languages moved the code down by 16px. With the shadow root nothing changed in any of them.
- What the page puts inside is the dot. Without a shadow root the editors take its place.

## Not checked

Other browsers, screen readers, and the bar and the dots as elements. The tests of the version with a shadow root were not all made to pass: some that failed only look at the markup in a way that a shadow root stops.
