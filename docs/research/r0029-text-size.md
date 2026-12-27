# r0029 feat(a11y): zoom and larger text on desktops, tablets and phones

- **Status:** Done in Chromium and WebKit, open on real devices
- **Date:** 2026-12-27
- **Decisions:** [d0063](../decisions/d0063-text-size.md)

Does the app hold up at 200%, as WCAG asks ([Resize Text](https://github.com/w3c/wcag/blob/main/understanding/20/resize-text.html), [Reflow](https://github.com/w3c/wcag/blob/main/understanding/21/reflow.html))? 10 views on 6 kinds of screen, with page zoom and with a larger default font size: `npm run build && node bench/text-size/audit.mjs dist <folder>`.

- **Desktops and tablets lost nothing**, desktops not at 400% either.
- **Zoom and a larger font size look the same,** because all lengths are rem.
- **Phones at 200% lost content.** There was no room for the title. The link key, Replay and the key that hides the keyboard went off the screen, and names were cut to a few letters.
- **The text size that is set in a phone did nothing.** Browsers ignore it, unless a page asks for it, see 2 and 4.
- **WebKit 26.6 lays the app out like Chromium,** with the same number of letters and lines on all six screens, zoomed to 200%.
- **WCAG has no smallest font size.** Ours is 12px.

![A phone at 200%, before and after: the code, the dots, and the result alone.](text-size/phone-200.png)

## Options

1. **Make room on small screens.** Below 19rem the bar has a second row, names wrap and keys stack. It costs one or two lines of code at 200%. Hiding the knob instead would take undo away from thumbs, and a bar that scrolls sideways hides the link key.
2. **`<meta name="text-scale" content="scale">`.** All follows the setting of the phone, media queries too. The dot does not: it is a page of its own. In Chrome and Edge [since 146](https://caniuse.com/mdn-html_elements_meta_name_text-scale), others ignore it. Needs 1.
3. **A size for the code alone**, 100 to 200%, next to Theme and in the search. WCAG does not ask for it.
4. **iPhones and iPads.** Safari tells their setting only by `font: -apple-system-body` ([WebKit 260880](https://bugs.webkit.org/show_bug.cgi?id=260880)). Used as it is, it makes all text 17px instead of 16px. So `index.html` only reads it, and scales the root by what it is above 17px: nothing changes at the normal setting. It stops at 200%. Not on Macs, where that font is smaller.

For 4, `#app` is a size container named `page`, and the queries for little room ask that. In a media query, rem ignores the font size of the root, so the layout would not follow.

## Along the way

The editor kept three lines free below the cursor, also where only two fit. On a phone on its side at 200%, that put the cursor out of sight.

## Not checked

**4 on a real iPhone.** Only Apple's builds of WebKit know that font ([`enable-if=WTF_PLATFORM_COCOA`](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/css/CSSValueKeywords.in)), so the tests and the audit play its answer. To try it: Settings, Accessibility, Display & Text Size, Larger Text, and then load the page again. It does not change while the page is open.

Firefox and its “zoom text only”, a real phone keyboard, and people who use these settings. The height of the keyboard is a guess: 40% of the screen, or half of it on its side.
