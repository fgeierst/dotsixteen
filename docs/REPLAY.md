# Proposal: replay a session from the time knob

**Status: proposed.** Nothing here is built. Written in December 2026.

A play key next to the time knob types the dot again from its first step, in the code and in the result, while the knob turns by itself.

The steps are already there: undo keeps up to 1,000 per dot, across all three editors, and they survive a reload. What is missing is a way to run through them, and a way to do that without touching the saved dot.

## What it looks like

![The line of controls three times: today, with a play key to the right of the time knob, and during a replay, with a pause key and the step in the display](replay.png)

*Today; with the key; during a replay. A mock-up in the real app.*

- **The key** is 2rem wide, right of the knob and close to it. It shows a triangle, and two bars during a replay. With nothing to replay it is dimmed, but keeps its place, so that nothing moves with the first edit.
- **The knob** turns with every step, as if by hand. This shows that the two belong together.
- **The display** shows `replay` and the step, in the dots that turning the knob already uses. They stay until the replay is over.
- **In windows below 22rem** the key is hidden: at 320 pixels it would leave the title about 6 letters. The search has the command "Replay" at every size.

### Why a key of its own

| Option | For | Against |
|:--|:--|:--|
| **A key next to the knob** | Seen at once, one tap, a real button for keyboard and voice | Takes 36 pixels from the display, so the length of the link is hidden a little sooner |
| A click on the knob plays | No new control | A click undoes one step today. On a phone that is the easiest undo there is |
| A key in the display, while the knob turns | Takes no room | Gone after 0.9 s, and hard to find or reach by keyboard |
| Give the knob a spin, and it runs on | Fun | Nobody would find it, and it needs another way for keyboards anyway |

## How it behaves

**The rule: the key only shows the past, the knob goes there.** A replay changes nothing that is saved. Turning the knob is undo and redo, as today.

| What you do | What happens |
|:--|:--|
| Press play at the last step | It starts from the oldest step and runs to the last |
| Press play with the knob turned back | It goes on from there to the last step. Arriving is the same as having turned the knob there |
| Press it again | It pauses, and goes on with the next press |
| Turn the knob | The replay ends at this step, and the knob takes over. From here you can edit, and as with undo, that drops the later steps |
| Press Escape, click into the code, or open the dots | The replay ends, and all is as before it, with the cursor and the scroll position |
| Switch to another tab | It pauses |
| Copy the link, save as HTML | You get the dot as it was before the replay |

The editors are read-only during a replay, also while it is paused. Otherwise one stray key would drop everything after that step.

The code scrolls along, and a folded language opens when something changes in it. Scrolling by hand stops that until play is pressed again. The focus stays on the key, so no on-screen keyboard opens. With the result shown alone the whole line is hidden, and the key with it.

### Speed

| | |
|:--|:--|
| Typing | 30 ms per character, at most 600 ms per step |
| Between steps | 250 ms |
| The whole replay | At most 60 s. Longer ones are sped up evenly |

A session of 59 short steps takes about 25 s. A paste appears at once, and a turn of the value knob is one step, because that is how undo stores them.

These are first guesses, to be tuned by eye. The real rhythm is not available: undo stores no times, and it would mostly show people thinking.

## What it cannot show

It replays the undo steps, not a recording:

- Steps that were undone and then typed over are gone.
- Only the last 1,000 steps are kept, and about 100,000 characters after a reload. A longer session starts in the middle.
- Changes to the title are not steps.
- **A link has no steps**, so nobody else can replay your dot. Sharing replays is not part of this proposal.

## Why not just call redo on a timer

We tried that on the current build, with a dot of 59 steps:

| Finding | What it means |
|:--|:--|
| One step every 40 ms: the script did not run once until the end. Every 100 ms or slower: 23 times | The pause before a script runs starts again with each edit, so the speed would decide what the result shows |
| A dot with one `alert` opened it 12 times | A replay must not repeat what acts on the outside world |
| One step every 400 ms: the link was saved 59 times | A replay would write old versions over the dot |
| Reloading in the middle: the text was safe, but **all steps were gone** | The saved steps belonged to another text than the link, so they were dropped |
| All 59 steps were announced | Too much for a screen reader |

One step took about 1 ms at full CPU speed, so speed is not a problem.

The lost steps are a bug today, without a replay: undo once and reload before the save, within 300 ms, and the undo steps are gone. The replay avoids it by design, but it deserves its own fix.

## How it would work

The replay never touches the undo stacks or the saved dot. It works on copies, and only the editors and the result show them.

| Where | Change |
|:--|:--|
| `src/core/replay.ts`, new | The player: computes the texts, keeps the time, and handles play, pause and end. In the chunk that loads a second after the start |
| `src/editor/history.ts` | `steps()` returns copies of both stacks. `seek(n)` moves to a step, for when the knob takes over. While a replay runs, `input` events are not recorded, and `save()` uses the cursor from before it |
| `src/core/session.ts` | Splits the dot in two: the one that is saved and copied, and the one that is shown. A replay only changes the second |
| `src/core/knob.ts` | Lets the player turn the knob and hold the display. Turning by hand ends the replay |
| `src/solid/App.tsx`, `src/app.css` | The key |
| `src/core/palette.ts` | The commands "Replay" and, during one, "Stop replay" |

**Texts.** The player undoes all steps on copies of the three texts to get the start. Then it applies them one by one, a part of a step per frame. It goes by the clock and not by frames, so a slow device skips letters instead of slowing down.

**Editors.** Text goes in with `setRangeText` and an `input` event, as undo does it. So coloring and scrolling need nothing new.

**Result.** HTML and CSS are patched into the running page, as when typing. Scripts follow rules of their own:

1. They run at the end of a step, at most every 500 ms, and only if the code parses.
2. If the JS has `alert`, `fetch` or the like (`EFFECTS` in `session.ts`), it runs only once, at the end. The same check misses scripts and handlers in the HTML, as it does today.
3. The message about a stopped loop is held back until the end.

Preview tabs follow the replay, because they are sent what the result shows. That is useful for presenting.

**Saving.** Because the undo stacks and the saved dot stay as they are, closing the page in the middle of a replay loses nothing.

**Size.** The key has to be in the page from the start: what loads later must not move anything. The rest loads later. `bench/perf.mjs` sets the limit for the start at 33,500 bytes, and the page has 33,191, so the changes to the session and the history have to be small, or the limit raised with a reason.

## Accessibility

- The key is a button named "Replay", then "Pause", then "Resume". It comes after the time knob in the tab order.
- Spoken: "Replaying 59 steps", "Paused at step 12 of 59", "Replay finished", "Replay ended". Not the single steps.
- With reduced motion, each step appears whole and the knob does not turn smoothly.
- **Flashing:** a sped-up replay can change the page up to 16 times a second. If many steps in a row change large areas of color, that flashes. Before this ships, we have to measure it against the WCAG limit of three flashes a second, and if needed slow down steps that change the CSS.

## Tests

- **`test/fuzz-session.test.mjs`:** replays that start, pause, end and are cut off by a reload, among all other events. Link, recent dots and undo steps must be as without them.
- **`test/fuzz-editor.test.mjs`:** a finished replay ends with the same text as before, for any edits. `seek(n)` gives the same as that many undos.
- **`test/app.test.mjs`:** play, pause, the knob taking over, Escape; `alert` opens once; a stray key changes nothing.
- **`test/a11y.test.mjs`:** the new tab stop, what is spoken, and a window of 320 pixels.
- **`bench/perf.mjs`:** startup and typing stay as they are.

## In what order

1. Split the shown dot from the saved one, and add `steps()` and `seek()`. Nothing visible changes.
2. The player with the command "Replay", one whole step at a time. Now we can see if it is worth having.
3. The key, the turning knob and the display.
4. Typing within a step, and tuning the speed.

## Open questions

1. **Should a replay be shareable?** It is probably what people will ask for next, but the steps would make links longer, and they show what the author deleted. Suggestion: wait until replays are used.
2. **Should undo store times from now on?** They cannot be added later for old sessions. Suggestion: no, as long as an even speed looks good.
3. **Is 60 s the right limit** for 1,000 steps? Only trying it will tell. Dragging the knob already is the way to skip ahead.
