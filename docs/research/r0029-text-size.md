# r0029 feat(a11y): zoom and larger text on desktops, tablets and phones

- **Status:** Done in Chromium, open on real devices. 1 to 3 below are built on `claude/amazing-dirac-6pdw7s`, 4 is not
- **Date:** 2026-12-27

Does the app hold up at 200%, as WCAG asks ([Resize Text](https://github.com/w3c/wcag/blob/main/understanding/20/resize-text.html), [Reflow](https://github.com/w3c/wcag/blob/main/understanding/21/reflow.html))? 10 views on 6 kinds of screen, with page zoom and with a larger default font size: `npm run build && node bench/text-size/audit.mjs dist <folder>`.

- **Desktops and tablets lost nothing**, desktops not at 400% either.
- **Zoom and a larger font size look the same,** because all lengths are rem.
- **Phones at 200% lost content.** There was no room for the title. The link key, Replay and the key that hides the keyboard went off the screen, and names were cut to a few letters.
- **The text size that is set in a phone did nothing.** Browsers ignore it, unless a page has `<meta name="text-scale">`.
- **WCAG has no smallest font size.** Ours is 12px.

![A phone at 200%, before and after: the code, the dots, and the result alone.](text-size/phone-200.png)

## Options

1. **Make room on small screens.** Below 19rem the bar has a second row, names wrap and keys stack. It costs one or two lines of code at 200%. Hiding the knob instead would take undo away from thumbs, and a bar that scrolls sideways hides the link key.
2. **`<meta name="text-scale" content="scale">`.** All follows the setting of the phone, media queries too. The dot does not: it is a page of its own. In Chrome and Edge [since 146](https://caniuse.com/mdn-html_elements_meta_name_text-scale), others ignore it. Needs 1.
3. **A size for the code alone**, 100 to 200%, next to Theme and in the search. WCAG does not ask for it.
4. **iPhones, not built.** `font: -apple-system-body` on the root follows their setting, but it is said to change the normal size too, on Macs as well ([WebKit 260880](https://bugs.webkit.org/show_bug.cgi?id=260880)). It needs a real iPhone to try. Page zoom in Safari works without it.

## Along the way

The editor kept three lines free below the cursor, also where only two fit. On a phone on its side at 200%, that put the cursor out of sight.

## Not checked

Safari, Firefox and its “zoom text only”, a real phone and its keyboard, and people who use these settings. The height of the keyboard is a guess: 40% of the screen, or half of it on its side.
