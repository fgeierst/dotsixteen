# Packing the steps of a dot

A link held a dot, but not how it came about, so nobody else could [replay](REPLAY.md) it. The steps were too large for that: about 12,000 characters for a session of 1,500 steps, when some apps cut links off after 8,000.
`packages/dot/src/steps.ts` packs them into about 1,700, 7 times smaller than deflate. How that was measured: [r0018](research/r0018-steps.md).

```ts
const steps = encodeSteps(history.steps())        // text for a link or a record
const { done, undone } = decodeSteps({ steps, texts })  // the same steps again
```

Unpacking gives the list that `history.steps()` gives, so playing and turning the knob cost the same as before. It happens once, before the first step, in `worker.ts`: 10,000 steps take 0.7 s with the CPU slowed down 4x.

## How it works

1. **Backwards from the newest, like git.** Git keeps the newest version whole and older ones as changes to it. We have the newest: it is the dot in the link. A step back takes out what was typed, and that is there to be seen. So typed text is never stored, only its place and length. Deleted text is stored.
2. **Guessing the place and the length.** A step mostly ends where the next one begins, and mostly is one word. A model guesses each yes or no, such as "does it end here?", from what is around it and what the last steps did. Only the surprise is stored, by arithmetic coding. A word typed after another one takes about a bit, and in a long run less.
3. **Guessing deleted text.** The same model guesses it bit by bit, from the letters before it, as the PAQ compressors do. It first reads the code of the dot, because what was deleted looks like it. Without that, the steps are 46% larger.

What is left is mostly what cannot be guessed: which letter was mistyped, and where somebody clicked.

**A check** of 16 bits at the end covers both the steps and the texts they belong to. A link that was cut off, or steps of another text, are refused.
**Limits** are those of undo: 10,000 steps and 500,000 characters for each stack. Older steps are left out, and a small link cannot unpack to gigabytes.

**Any change to the model is a new format**, even a constant: then old links cannot be read. `VERSION` has to go up, and the old model has to stay for reading. `test/fuzz-steps.test.mjs` holds a sample.
All browsers must calculate the same. That is why there is no `Math.exp`, which may differ in the last digit; sums and products may not. Tested in Chromium only.

## In a link

If [its replay is shared](#sharing-replays), Copy link gives `#dot=…&steps=…`, so whoever opens it can replay the dot. The address bar has no steps: they would have to be packed again after every edit.

- **The steps come last.** An app that cuts off the link mostly takes the replay, and the dot is still there. Older versions ignore them.
- **They are only there to be replayed.** The time knob has none of them, and a replay always ends at the last one.
- **Everyone has their own history.** With the first edit, also of the title, the steps that came with the link are gone, and one's own begin. A fork begins with none, also of one's own dot; Back returns to the original with all of its steps.
- **Passing it on** unchanged keeps the steps.
- **If they do not fit**, or are damaged, it is a link without a replay.
- **They show what was deleted**, such as a password that was pasted by mistake.

## In an account

If its replay is shared, the record of a dot has the steps too, as `steps` in `lexicons/dot.json`, so short links (`#at=…`) can be replayed the same way. One's own other devices get them back as undo steps.

- **Records are public, and dots are synced without anyone pressing Copy link.** So this publishes what was deleted, and what will be from here on.
- **Without steps** a record is as good as before: if they do not fit the text, or would make it larger than 1 MB, `steps` is empty.

## Sharing replays

**Each dot remembers whether its replay is shared, and it is off at first**, because the steps show what was deleted, see [d0052](decisions/d0052-share-replay.md). The play key and undo work either way; this is only about links and records.

- **The switch** is in what follows on Copy link, because that is where one shares. It says who can watch: whoever gets the link, or with an account, everyone. Turning it copies the link again. The search has it too, as **Share replay** and **Stop sharing replay**.
- **The record says it too:** it has `steps`, or not. So all devices of an account agree, without a setting of their own. If a dot is shared but there are no steps that fit, `steps` is empty.
- **It reaches the account without an edit**, a few seconds later. If a device was offline, it is made up for. If two devices disagree, the one that has changed it wins.
- **All dots at once:** the login has a box for that, which is not ticked, and the account has it too. Ticked, the replays of all dots are shared, unless one turns a single one off after that. Unticked, all are taken out of the account, also of dots that this browser does not have, and each can still be shared by its switch.
- **What links have does not count at the login:** a link goes to a few people, a record to everyone.
- **A fork** is a dot of its own.
- **What cannot be taken back:** links that were copied before keep their steps, and others may have copied a record.

It is in `sharing.ts`, and kept in `localStorage` under `replays`.

