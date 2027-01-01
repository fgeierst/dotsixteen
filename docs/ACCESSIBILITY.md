# Accessibility

**By keyboard.** Tab and Enter accept a suggestion; Escape closes the list, and then Enter starts a new line. Tab also expands an Emmet abbreviation (HTML and CSS) or indents; press Escape and then Tab to leave an editor. The heading of the editor shows this while Tab indents; screen readers are told, also when Tab is about to leave. An editor that is reached with Tab has a ring, and Tab goes on to the next until something is typed.
The knobs turn with the arrow keys. Alt ↑ and ↓ turn the number or color at the cursor, or list the options of a value. Add Shift to turn by ten steps. Anywhere else, Alt ↑ and ↓ move the line. On a knob, Enter or Escape goes back to the code and keeps the value. Without dragging, a click on its right half is a step up, and on its left half a step down. While it is dragged, Escape takes that back. While the cursor is on a value, the heading of the editor shows the shortcut, in place of the way out.
The first Tab stops on the page are skip links to the editor, the result and the menu. Suggestions are an ARIA listbox: arrow keys choose, Escape closes. The search works the same way.
The divider moves with the arrow keys, Home and End. The dots and what follows on Copy link are modal dialogs: Tab stays inside, and the focus goes back to where it was when they close.

**By screen reader.** Editors are labelled native text fields. The app speaks (`ariaNotify`) when:

| When | Because |
|:--|:--|
| An action has a result that is not where the focus is: copied, saved, forked, resized by a command | Others see it in the page |
| A key changed the text: a suggestion, Emmet, commenting, a closing tag, formatting, undo (with what changed) | Screen readers only read out what is typed |
| A key did nothing, or Tab changed its meaning | Silence sounds like a broken key, or a trap |
| Something went wrong: an error in the code, a dot is too large to save | Once, not after every pause in typing, and again when it is over |
| The search has settled: how many results | The list gets shorter without a word |

It stays silent about indenting, about autosave, about every update of the result, and where a control says it itself.

**By voice.** Names contain what is visible, and are unique. Everything works with a plain click. One on the divider, which is named for what it does, gives the result all the room, and another brings the code back; sizes in between need dragging or the arrow keys.

**Zoomed in and high contrast.** Works in a window of 320 by 256 pixels, which is 1280 by 1024 at 400%. Light and dark follow the system, or the theme chosen below the dots; high contrast and more contrast follow the system.

`npm test` checks all this. Every test of the app ends with a check by axe; `test/a11y.test.mjs` opens every view in seven modes, and walks through the keyboard flows, where after each key the focus must be visible, marked and named.
It checks what screen readers and voice control are given, not what they make of it: **it has not been tested with real ones yet.**
