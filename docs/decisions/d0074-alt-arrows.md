# d0074 feat(editor): Alt ↑ and ↓ turn the value, and move the line elsewhere

- **Status:** Accepted
- **Date:** 2026-12-29
- **Research:** [r0034](../research/r0034-shortcuts.md)

## Context

VS Code, CodeMirror and Ace move the line with Alt ↑ and ↓. Here, these keys already turn the number or color at the cursor, or list the options of a value ([d0030](d0030-values.md)). In a sample of 9 lines of CSS, that was so at 17 of 89 positions of the cursor.

## Decision

The value wins. With the cursor on a number, a color or a value with options, Alt ↑ and ↓ do what they do today. Everywhere else, they move the line, or the selected ones, within their language.

## Alternatives

- Ctrl Shift ↑ ↓, and ⌃ ⌘ ↑ ↓ on a Mac, as in Sublime Text: no conflict, but fewer people know them.
- No key for moving lines: cutting and pasting does it.

## Consequences

- On a value, the line does not move, which people used to VS Code may not expect. The outline of the value at the cursor ([d0071](d0071-value-hints.md)) shows which of the two it will be.
- With several lines selected, there is no value at the cursor, so they move.
- Shift Alt ↑ and ↓ turn a value by ten steps, so duplicating lines with them, as in VS Code, would have the same conflict.
