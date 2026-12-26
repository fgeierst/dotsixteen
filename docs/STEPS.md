# Packing the steps of a dot

**Status: the packing is built and tested, but nothing uses it yet.** Written in December 2026.

A link holds a dot, but not how it came about, so nobody else can [replay](REPLAY.md) it. The steps were too large for that: about 12,000 characters for a session of 1,500 steps, when some apps cut links off after 8,000.
`packages/dot/src/steps.ts` packs them into about 1,700.

```ts
const steps = encodeSteps(history.steps())        // text for a link or a record
const { done, undone } = decodeSteps({ steps, texts })  // the same steps again
```

## How small

Ten simulated sessions, with 1,256 to 1,709 steps each for about 5 kB of code. Characters in a link, all ten added up:

| | Characters | |
|:--|--:|:--|
| As `localStorage` has them, JSON | 375,244 | not packed for a link |
| JSON, deflate | 120,208 | what links use for the code |
| JSON, Brotli 11 | 97,337 | |
| Only what git would keep, deflate | 84,201 | see below |
| **`steps.ts`** | **16,854** | 7 times smaller than deflate, about 7 bits for a step |

The code of these dots takes 26,774 characters, so with its steps a link gets about 60% longer.
10,000 steps, the most that undo keeps, took 10,673 characters.

**The sessions are made up:** `bench/steps/sessions.mjs` writes real code with the real keys and undo history of the editor, with typos, pauses, suggestions, pastes and changed numbers, as often as we guessed. Real people will differ. The model was tuned with other sessions than these, but by the same simulator.

## How fast

Unpacking gives the list that `history.steps()` gives. **So playing and turning the knob cost the same as before**: nothing is unpacked on the way. It happens once, before the first step:

| CPU 4x slower | Pack | Unpack |
|:--|--:|--:|
| A session of 1,500 steps | 0.1 s | 0.1 s |
| 10,000 steps | 0.6 s | 0.7 s |

That is too long for the main thread, so it belongs in `worker.ts`. One 200,000-character deletion, near the limit, takes about 0.45 s at full speed.

## How it works

1. **Backwards from the newest, like git.** Git keeps the newest version whole and older ones as changes to it. We have the newest: it is the dot in the link. A step back takes out what was typed, and that is there to be seen. So typed text is never stored, only its place and length. Deleted text is stored.
2. **Guessing the place and the length.** A step mostly ends where the next one begins, and mostly is one word. A model guesses each yes or no, such as "does it end here?", from what is around it and what the last steps did. Only the surprise is stored, by arithmetic coding. A word typed after another one takes about a bit, and in a long run less.
3. **Guessing deleted text.** The same model guesses it bit by bit, from the letters before it, as the PAQ compressors do. It first reads the code of the dot, because what was deleted looks like it. Without that, the steps are 46% larger.

What is left is mostly what cannot be guessed: which letter was mistyped, and where somebody clicked.

**A check** of 16 bits at the end covers both the steps and the texts they belong to. A link that was cut off, or steps of another text, are refused.
**Limits** are those of undo: 10,000 steps and 500,000 characters for each stack. Older steps are left out, and a small link cannot unpack to gigabytes.

**Any change to the model is a new format**, even a constant: then old links cannot be read. `VERSION` has to go up, and the old model has to stay for reading. `test/fuzz-steps.test.mjs` holds a sample.
All browsers must calculate the same. That is why there is no `Math.exp`, which may differ in the last digit; sums and products may not. Tested in Chromium only.

## Where it could go

| | How | |
|:--|:--|:--|
| A link | `#dot=…&steps=…` | Versions without this ignore `steps`, and an edit drops it |
| AT Protocol | An optional `steps` in `lexicons/dot.json`, as text | 1,700 characters are nothing next to the limit of 1 MB |

**To decide first:** steps show what the author deleted, such as a password that was pasted by mistake, and records are public. Suggestion: only if asked for, as "Copy link with replay", and not with every Copy link or sync.

## Try it

```sh
node bench/steps/run.mjs            # the sessions it was tuned with
node bench/steps/run.mjs --holdout  # those above
```
