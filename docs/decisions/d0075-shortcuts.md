# d0075 feat(a11y): a list of all shortcuts, and a switch to turn them off

- **Status:** Accepted
- **Date:** 2026-12-29
- **Research:** [r0034](../research/r0034-shortcuts.md)

## Context

Ctrl/⌘ / commented lines, but nothing in the app said so. The research suggested three more keys. Each key that the app takes may be one that a screen reader needs, and a page cannot detect one.

## Decision

- **One dialog lists all keys.** It is in the search, and below the dots for those who do not search.
- **A switch in it turns off all custom shortcuts,** for all dots in this browser. The app then does not even keep the key from others, and hides the hints that name one. The logo leads back to the switch.
- **Undo, redo, Tab, Shift Tab and Escape stay.** The browser's own undo does not know the edits of the app, and Escape and then Tab is the way out of an editor.
- **Ctrl/⌘ X with nothing selected cuts the line.** Ctrl/⌘ C does not copy it.
- **Ctrl/⌘ # comments too,** because / is hard to reach on German keyboards.
- **Ctrl Space asks for suggestions,** as in [d0026](d0026-ctrl-m.md), whose branch was never merged.

## Alternatives

- Copying the line too, as VS Code, IntelliJ and CodeMirror do. The reason against it is not recorded.
- A choice of keys for each command: not small.

## Consequences

- With the switch off, Ctrl/⌘ S saves the page of the editor, as the browser does by itself.
- The switch works as soon as the search has loaded, a second after the start. Until then the keys work.
- What loads with the first focus is about 3% larger, so its budget went from 14,000 to 14,700 bytes.
