# r0036 feat(a11y): the app through a screen magnifier

- **Status:** Done: A to E are built, see [d0074](../decisions/d0074-magnifier.md). A test with ZoomText is open
- **Date:** 2026-12-27
- **Version:** 0.31.0

What does someone see of the app who enlarges the screen four times, as with ZoomText? One sixteenth of it. We went through four flows of six steps each: try an idea, find out what is wrong, show it to someone, pick it up again. All steps with pictures are on a [canvas](https://claude.ai/artifact/HH81Aiz6vj88fXVeUJKvbM) (private to its owner).

## How

A script used the built app in Chromium, at 1920 by 1080 in the light theme. It moved a lens of 480 by 270 px like a magnifier: after the mouse pointer, the text cursor or the focus, whichever moved last, as soon as that comes within 15% of the edge. It measured how much of each part was in the lens.

The 15%, and following the pointer, the text cursor and focused controls, are what the [manual of ZoomText](https://support.freedomscientific.com/content/documents/manuals/ZoomText/ZoomText_User_Guide_English_US.pdf) shows in its pictures of the settings (pages 144 to 148). In a [survey by WebAIM](https://webaim.org/projects/lowvisionsurvey2/), 17.9% enlarge by 400% or more, and 19.3% use mainly ZoomText.

**Not checked:** ZoomText itself was not used, and nobody with low vision was asked.

- For a focused control, ZoomText also shows as much as it can of the window around it (“smart alignment”). The script did not do that. By calculation, “Link copied” would still be 56 px outside, but the switch for the replay may come into view with its name.
- It may also follow the chosen row of a list (`aria-activedescendant`).

## Found

Working in the code is fine. What fails is feedback: in 9 of 24 steps, what an action did was out of view.

| After | What was out of view | How far |
|:--|:--|--:|
| Typing HTML or CSS | The change in the result | 163 to 308 px |
| A click on a number | The knob, at the right edge of the sheet | 85 px |
| A mistake in the JS | The message, in the heading. The red number of the line was in view | 70 px |
| Copy link | “Link copied”, and what the switch for the replay does. The focus is on Close, at the other side | 111 to 128 px |
| A click on Time | The change in the code | about 340 px |

- To look at the result once and come back, the lens goes 810 px.
- Three results are only said to screen readers: “Undone in …”, “No more errors” and “This dot is shared with its replay”.
- **A bug, for everyone:** the chosen row of the search has a contrast of 1.2:1 while the mouse pointer rests on it. In `palette.css`, the background of `:hover` wins over that of `aria-selected`, and the light text stays.
- These work well: suggestions at the cursor, the jump from an error to its line, and dots that open where one has left them.

## Options

Each was tried in the running app with a few lines from outside, and seen through the same lens.

| | Option | In the lens then | Cost |
|:--|:--|:--|:--|
| A | The chosen row stays black under the pointer | 14.7:1 instead of 1.2:1 | None |
| B | The knob beside its number | All of the knob, and the number | Covers what follows on the line |
| C | One column after Copy link | “Link copied” and all about the replay | The QR code goes below, see [d0050](../decisions/d0050-copy.md) |
| D | Undo says on the display what it did | The message, beside the knob | One more thing on the display |
| E | A click on the red number opens the message there | All of the message | Covers two or three lines. Adds to [d0028](../decisions/d0028-errors.md) |
| F | A key that swaps code and result | The result, in place of the code | One more key. Not if the lens has moved to the right: then it is 48 px outside |
| G | A narrow column of code | 84 px of the result | Works today, with Home on the divider. Long lines wrap |

**Recommended:** A to D first, then decide on E and F, then try it with someone who uses ZoomText.
