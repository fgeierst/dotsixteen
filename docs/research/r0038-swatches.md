# r0038 feat(editor): a color dot before each color value

- **Status:** Done: built, tried and removed again
- **Date:** 2026-12-29

## Question

VS Code shows a small square in its color before each color value. Can our editor show a dot like that?

## Why it is hard here

One types into a plain `<textarea>`, whose text is see-through. The colored text is painted below it, and both must line up exactly. A text field cannot make room at a single spot, so a dot has no place of its own.

VS Code paints text and cursor itself. It [injects a no-break space](https://github.com/microsoft/vscode/blob/main/src/vs/editor/contrib/colorPicker/browser/colorDetector.ts) before the color, only in the painted line, and draws it as a square with a border, 0.8em high. The file does not change, and the cursor knows of it.

## What we built

It is in the history: `4b18150` is the first version, `ed30d16` the last. The dots had the colors of names, `#abc`, and functions such as `rgb()`, in CSS and in a `style` of the HTML. They followed while a color was turned.

1. **In the usual space, 1 character wide.** The dot was too small and too close to the word.
2. **In a wider space.** `word-spacing` is the only way to make room in a text field, and it widens all spaces alike. With 1.8 characters, a dot of 0.7em fits, but not with a full space at its left. That takes 2.6 characters, and then two spaces of indentation look like five.
3. **Without a space before the color,** as in `(gold` or `,teal`, there is no room at all. This is common in gradients.

## Positions without a space

![Four times the same CSS with gradients. From the top: a small dot above the first letter, a small dot between the two characters, a dot over the character before, and a bar under the word.](swatches/positions.png)

| From the top | Result |
|:--|:--|
| Above the first letter | Looks misplaced |
| Between the two characters | Covers a part of the bracket or comma |
| Over the character before | Covers it |
| A bar under the word | Covers nothing, but looks unlike the other dots |

## Invisible characters in the text field

They would give each dot its room, as in VS Code. We did not build or measure this. Speed is probably not the problem, as it is one character per color. But the characters would be part of the text: they would have to be taken out for copying, saving, searching and running, the arrow keys would stop at them, and putting them in by script can break undo.

## Result

The user decided to have no dots. To see a color, there is the result, and the ring around the knob of a color shows the ones to come.

It is worth another try if the editor no longer types into a text field, or if a text field can make room at a single spot.
