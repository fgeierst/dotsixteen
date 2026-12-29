# r0036 fix(a11y): knobs and option lists by keyboard, a UX study

- **Status:** Done. Measured on 0.34.0; 0.44.0 had built numbers 2 to 4 on its own, and turns the whole value with its unit. The rest is built as decided in [d0074](../decisions/d0074-value-keys.md), without 5
- **Date:** 2026-12-27
- **Decisions:** [d0074](../decisions/d0074-value-keys.md), [d0024](../decisions/d0024-line.md), [d0030](../decisions/d0030-values.md)

## Question

How well can the values in the code be changed without a mouse: numbers and colors on the knob, options in the list?

## Answer

All of them can. But nothing shows how, large steps take about 80 key presses, and two bugs damage the code.

## How

A walkthrough by script: 0.34.0 as built, Chromium on Linux, real key events. Focus, cursor, text and announcements were read after each key. The recommendations were built in a throwaway copy.
Not used: people, a screen reader, Firefox, Safari, macOS, Windows. Severity is a judgement. The time knob was left out.

## Found

### Severe: undo inside an open list, then Escape, eats the next line

The list keeps the length of the value it wrote last. `Ctrl Z` changes the text below it, and the next key (Escape or an arrow) replaces too many characters.

![1: End picks table-row-group in the list. 2: after Ctrl Z the list still says table-row-group. 3: after Escape, line 2 reads flexpx, and the line with gap is gone.](value-keys/undo.png)

### Severe: `0xff` becomes `1xff`

`0b11` becomes `1b11` too. The check in `knob.ts` that should leave out `0xff` takes `xff` for a unit, so a click on it has the bug as well.

### Major: nothing says that a value can be turned

Only the README and the tooltip of the knob name Alt ↑, and the knob is there only once a value is on it. The description of the editor names only the way out.

![Now, with the cursor in 16px, nothing changes. Proposed: a box around the value, and the heading says “Alt ↑↓ turns, Shift ×10”.](value-keys/cue.png)

The cursor has to be at the digits. In the unit or behind the semicolon, the key does nothing:

![Of the 13 cursor positions in “  gap: 16px;”, Alt ↑ works at 3: before, in and after 16.](value-keys/caret.png)

### Major: no large step in the editor

The tooltip promises ten with Shift, but that only works while dragging. Page Up takes ten steps, only on the knob, and no text names it.

![Key presses from the first character of the CSS. The values are in the table.](value-keys/effort.png)

| Task | Alt and arrows | By the knob, Page Up | Typed over | Proposed |
|:--|--:|--:|--:|--:|
| `width` 240 to 320 | 87 | 19 | 12 | 11 |
| `gap` 16 to 18 | 8 | | 8 | 4 |
| `display` flex to grid | 6 | | | 4 |

The sequences were chosen by hand, and may not be the shortest.

### Moderate: on the knob, keys lose the user

![The knob with its focus ring. After Ctrl Z the knob is gone and nothing has the focus. After End the code has scrolled and the knob is out of view.](value-keys/focus.png)

- `Ctrl Z` removes the knob, and the focus falls to the page. Tab then goes to the next language.
- Home and End scroll the code.
- Enter and Escape do nothing. In the list they keep the value or take it back, and return to the code.

### Minor

- **List:** only the last letter typed counts, so `inline-f` ends at `flow-root`. Page Up and Down do nothing, and Alt ↑ moves instead of closing. `display` has 22 options and `cursor` 36.
- **Announcements:** “gap 17” in the editor, but “17px” on the knob. A key held for 30 steps sends 30.

## To keep

- “Skip to CSS” is the second Tab stop.
- After Alt ↑ the cursor stays in the code. Escape and Tab go to the knob, Shift Tab goes back to the same character.
- The slider has a name, a value and a unit. The focus and the chosen option are easy to see.
- Escape in the list takes back what was tried. A select would only close, but here options are applied at once.

## Recommended, in this order

1. Undo in the list takes back what was tried, and closes it.
2. Leave out `0x`, `0b` and `0o`, by key and by click.
3. Shift means ten, in the editor and on the knob.
4. Mark the value, name the key in the heading, and add it to the description of the editor.
5. Alt ↑ and ↓ work anywhere in the line: the value at the cursor, else the next one, else the last.
6. Knob keys as in the list: Enter keeps, Escape takes back, undo returns to the code. Ignore Home and End.
7. List keys as in a select: several letters, Page Up and Down, Alt ↑ closes.
8. Say the unit in the editor too.

**Cost:** all eight together add 588 bytes to `palette`, which is then 34,453 bytes and over its budget of 34,200, and 27 bytes at the start. 354 of 356 tests for the app, accessibility and the editor pass. The other two expect the old description, and “margin -6” without its unit.

## Open

- On Windows, Alt Shift can switch the keyboard layout. Does that get in the way of Alt Shift ↑?
- Does a screen reader read all 30 announcements, or only the last?

## Sources

ARIA patterns for the [slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/), the [listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/) and the [select-only combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/).
Chrome DevTools also uses Shift and an arrow for ten, according to search results for its [shortcuts](https://developer.chrome.com/docs/devtools/shortcuts). The page itself was not read.
