# Replay a session from the time knob

**Status: built.** Designed and built in December 2026. This records what it does, and why.

The play key next to the time knob types the dot again from its first step, in the code and in the result, while the knob turns by itself.

The steps were already there: undo keeps them for each dot, across all three editors, and they survive a reload. What was missing is a way to run through them without touching the saved dot, and room for longer sessions.

## What it looks like

![The line of controls three times: today, with a play key to the right of the time knob, and during a replay, with a pause key and the step in the display](replay.png)

*Before; with the key; during a replay. From the mock-up.*

- **The key** is 2rem wide, right of the knob and close to it. It shows a triangle, and two bars during a replay. With nothing to replay it is dimmed, but keeps its place, so that nothing moves with the first edit.
- **The knob** turns by itself, which shows that the two belong together. It turns evenly for the whole replay, however long the single steps are, and takes 0.9 s to get up to speed and to come to rest, also for a pause. It is an animation of the browser, so it stays smooth while the page is busy.
- **The display** shows `replay` and the step, in the dots that turning the knob already uses. They stay until the replay is over.
- **In windows below 22rem** the key only shows during a replay: at 320 pixels it would leave the title about 6 letters. The search has the command "Replay" at every size.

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
| Press Escape, click into the code, or open the dots | The replay ends, and the code is as before it, with the cursor and the scroll position. A language that was opened stays open |
| Switch to another tab | It pauses |
| Copy the link, save as HTML | You get the dot as it was before the replay |

The editors are read-only during a replay, also while it is paused. Otherwise one stray key would drop everything after that step.

The code scrolls along, and a folded language opens when something changes in it. Scrolling by hand stops that until play is pressed again. The focus stays on the key, so no on-screen keyboard opens. With the result shown alone the line is hidden, but there is a key “Replay” beside “View source”, also for a dot from a link that brings one. It opens the code, because without that one would only see a page that jumps.

### Speed

| | |
|:--|:--|
| Typing | 30 ms per character, at most 600 ms per step |
| Between steps | 250 ms |
| The whole replay | At most about 60 s. Longer ones are sped up evenly, and beyond twice the speed, words appear at once |

A session of 59 short steps takes about 25 s. A paste appears at once, and a turn of the value knob is one step, also in several goes with less than a second between them, because that is how undo stores them. So is formatting, also of several languages.

These are first guesses, to be tuned by eye. A session of 10,000 steps goes by at 170 a second: that shows how a dot grew, but not each step. The real rhythm is not available: undo stores no times, and it would mostly show people thinking.

## What it cannot show

It replays the undo steps, not a recording:

- Steps that were undone and then typed over are gone.
- Only the last 10,000 steps are kept, see below. A longer session starts in the middle.
- Changes to the title are not steps.
- Links only have steps if the replay of that dot is shared, see [STEPS.md](STEPS.md#sharing-replays).

## Room for longer sessions

Undo kept 1,000 steps and 100,000 characters. Both limits are higher now, still in `localStorage`:

| | |
|:--|:--|
| Steps for each dot | 10,000. As typed words, they take about 270 kB |
| Characters for each dot | 500,000 to undo, and as many to redo |
| All dots together | 2 million characters, of the about 5 million that browsers give to a site |

Beyond that, the dots that were not edited for longest lose their steps first. When storage is full, steps go before any dot does: before, it was the oldest dot.

IndexedDB has more room, but writes later. Steps are saved when the page closes, and a write that begins then may never finish.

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

## How it works

The replay never touches the undo stacks or the saved dot. It works on copies, and only the editors and the result show them.

| Where | Change |
|:--|:--|
| `apps/dotsixteen/src/core/replay.ts`, new | The player: computes the texts, keeps the time, and handles play, pause and end. In the chunk that loads a second after the start |
| `packages/dot/src/editor/history.ts` | `steps()` gives the steps. After `freeze()`, `input` events are not recorded, and `save()` uses the cursor from before. `thaw(n)` ends that at a step |
| `packages/dot/src/runner.ts` | Splits the dot in two: the one that is saved and copied, and the one that is shown. A replay only changes the second |
| `apps/dotsixteen/src/core/knob.ts` | Lets the player drive the knob and hold the display. Turning by hand ends the replay |
| `apps/dotsixteen/index.html`, `apps/dotsixteen/src/app.css` | The key |
| `apps/dotsixteen/src/core/palette.ts` | The command "Replay" |
| `apps/dotsixteen/src/core/dots.ts` | The room for steps |

**Texts.** The player undoes all steps on copies of the three texts to get the start. Then it applies them one by one, a part of a step per frame. It goes by the clock and not by frames, so a slow device skips letters instead of slowing down.

**Editors.** Text goes in with `setRangeText` and an `input` event, as undo does it. So coloring and scrolling need nothing new.

**Result.** HTML and CSS are patched into the running page, as when typing, but at most every 250 ms. Scripts follow rules of their own:

1. They run at the end of a step, at most every 500 ms, and only if the code parses.
2. If the JS has `alert`, `fetch` or the like (`EFFECTS` in `runner.ts`), it runs only once, at the end. The same goes for scripts in the HTML, but not for handlers such as `onclick`.
3. Errors are not shown on the way, because most steps are half a thought. If one is left at the end, it shows then.

Preview tabs follow the replay, because they are sent what the result shows. That is useful for presenting.

**Saving.** Because the undo stacks and the saved dot stay as they are, closing the page in the middle of a replay loses nothing.

**Size.** The key has to be in the page from the start: what loads later must not move anything. The rest loads later. The start grew by 1.1 kB (3%), for the key and what the session and the history have to know. So its limit in `bench/perf.mjs` went up by as much. The other measurements show no difference beyond the noise.

### View transitions

They are used for the two jumps, where all of the code changes at once: it is wiped away from its end when a replay starts, and comes back the same way on Escape. Not for the steps:

- A transition shows a picture of the page while it runs, and a new one cuts off the one before. With a step every 250 ms, and letters in between, the code would never be seen typing.
- The result is an iframe, so from outside it is one picture. Inside, a transition would freeze the dot's own animations, and cut off transitions that the dot starts itself.
- Transitions of a single element, which would leave the rest of the page alone, are not in Baseline yet.

## Accessibility

- The key is a button named "Replay", then "Pause", then "Resume". It comes after the time knob in the tab order.
- Spoken: "Replaying 59 steps", "Paused at step 12 of 59", "Replay finished", "Replay ended". Not the single steps.
- With reduced motion, each step appears whole and the knob does not turn smoothly.
- **Flashing:** a replay changes the result at most four times a second, and runs its scripts at most twice. A flash is two changes, so it stays within the three a second that WCAG allows. What a script does by itself is up to the dot, as always.

## Tests

- **`test/fuzz-session.test.mjs`:** replays that start, end and are cut off by a reload, among all other events. Link, recent dots and result must be as without them.
- **`test/fuzz-editor.test.mjs`:** a replay can end at any step, and that gives the same as undo.
- **`test/fuzz-dots.test.mjs`:** steps go oldest first, only when they must, and before any dot.
- **`test/app.test.mjs`**, **`test/a11y.test.mjs`:** what the table above says, `alert` only at the end, what is spoken, and a window of 320 pixels.

## Open questions

1. **Should a replay be shareable?** Answered: yes, if one turns it on for that dot. Links then bring the steps, but do not start a replay by themselves, see [STEPS.md](STEPS.md).
2. **Should undo store times from now on?** They cannot be added later for old sessions. Suggestion: no, as long as an even speed looks good.
3. **Is 60 s the right limit?** Only trying it will tell. Dragging the knob already is the way to skip ahead.
