# d0004 feat(editor): our own editor, a `<textarea>` over highlighted lines

- **Status:** Accepted
- **Date:** 2026-12-22
- **Commits:** df3ea35, 1af6580
- **Research:** [r0001](../research/r0001-editors.md)

## Context

The editor is the largest part of most playgrounds, and startup mattered most.

## Decision

A transparent native `<textarea>` over painted lines, with a tokenizer adapted from MicroLighter. Only visible lines are in the DOM, and only changed ones are painted again.

## Alternatives

- CodeMirror 6, Ace, Monaco: 161 to 710 kB.
- prism-code-editor: was in the app first, slower in long code.
- CodeJar, MicroLighter on `contenteditable`: about 1 s per key at 50 KB.
- CSS custom highlights for the colors: 24 ms per key instead of 14.

## Consequences

- Editing, touch, IME and screen readers come from the browser.
- We maintain the editor. If we ever need multiple cursors, folding or search in the editor, CodeMirror 6 is the one to switch to.
