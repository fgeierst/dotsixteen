# r0034 feat(editor): keyboard shortcuts of code editors, and a small set for us

- **Status:** Done: built on 2026-12-29, without copying lines, see [d0046](../decisions/d0046-alt-arrows.md) and [d0047](../decisions/d0047-shortcuts.md)
- **Date:** 2026-12-27
- **Decisions so far:** [d0012](../decisions/d0012-palette.md) (Ctrl/⌘ K), [d0024](../decisions/d0024-values.md) (Alt ↑ ↓), [d0026](../decisions/d0026-format.md) (Ctrl/⌘ S)

## Summary

**Add three things, and show the one we hide.** All fit a `<textarea>`, and take no key from the browser.

1. **Ctrl/⌘ X and C with nothing selected** cut and copy the line. That deletes and duplicates lines too, without a new key to learn.
2. **Alt ↑ and ↓** move the line, where there is no value to turn.
3. **Ctrl Space** asks for suggestions, as [r0009](r0009-a11y.md) proposed.
4. **Ctrl/⌘ /** comments lines today, but neither the search nor the README says so.

## What people use

Only two studies we found count commands. Both are of Java or C# in big desktop IDEs, and 11 and 21 years old. We found no counts for VS Code, Sublime Text or online editors.

| | Eclipse, 2005 | Visual Studio, 2015 |
|:--|:--|:--|
| Who | 41 Java developers | 27 to 84 C# developers in one company |
| Copy, paste | 4.6%, 6.8% of commands | 5.4%, 8.0% |
| Save | 11.3% | 4.5% |
| Suggestions | 6.7% | 19.7%, most of them open by themselves |
| Suggestions, asked for by hand | not separate | on 54% of days, 3.7 times a day |
| Text search | not in the top 10 | on 89% of days, 7.7 times a day |
| Comment or uncomment | not in the top 10 | on 52% of days, 2.3 times a day |
| To the next or previous word | 7.3%, 5.9% | left out of the count |

- **The basics are most of it:** the clipboard, saving, suggestions, and moving by word. The browser gives a `<textarea>` the clipboard and the words.
- **Keys matter:** 84% of the commands in Eclipse came from the keyboard.
- **Moving and duplicating lines** is in neither top 10. One developer who counted a day in IntelliJ duplicated 14 lines, commented 26 times, formatted 44 times and searched the file 32 times. That is one person.

So the case for line keys rests on what follows: every editor has them.

## What the editors agree on

Default keys, Windows and then Mac if it differs. `Mod` is Ctrl, and ⌘ on a Mac.

| | VS Code, Monaco | Sublime Text | IntelliJ | CodeMirror 6 | Ace |
|:--|:--|:--|:--|:--|:--|
| Comment lines | Mod / | Mod / | Mod / | Mod / | Mod / |
| Find | Mod F | Mod F | Mod F | Mod F | Mod F |
| Cut the line, nothing selected | Mod X | Mod X | Mod X | Mod X | an option, off |
| Move line | Alt ↑ ↓ | Ctrl Shift ↑ ↓, ⌃ ⌘ ↑ ↓ | Alt Shift ↑ ↓ | Alt ↑ ↓ | Alt ↑ ↓ |
| Duplicate line | Shift Alt ↑ ↓ (Linux: Ctrl too) | Mod Shift D | Mod D | Shift Alt ↑ ↓ | Alt Shift ↑ ↓, ⌘ ⌥ ↑ ↓ |
| Delete line | Mod Shift K | Ctrl Shift K, no default listed for Mac | Ctrl Y, ⌘ ⌫ | Mod Shift K | Mod D |
| New line below | Mod Enter | Mod Enter | Shift Enter | Mod Enter | none |
| **Mod D** | **select next match** | **select next match** | **duplicate** | **select next match** | **delete line** |
| Go to line | Ctrl G | Ctrl G | Ctrl G, ⌘ L | Mod Alt G | Mod L |
| Suggestions | Ctrl Space | Ctrl Space | Ctrl Space | not checked | not checked |
| Format | Shift Alt F (Linux: Ctrl Shift I) | none listed | Ctrl Alt L, ⌘ ⌥ L | none | none |
| All commands | Mod Shift P, F1 | Mod Shift P | Ctrl Shift A, ⌘ ⇧ A | none | F1 |

- **All five agree** on commenting and finding, and four on cutting the line.
- **Alt ↑ ↓** moves lines in three of five, and those are the three that web pages embed.
- **Mod D has three meanings**, and in browsers a fourth: a bookmark.

## Online editors

Those we could read up on take over the keys of a known editor, and add a few.

| | Built on | Its own keys |
|:--|:--|:--|
| CodePen | CodeMirror | Mod K or Mod P for all commands, Mod S saves. Emmet. Sublime and Vim keys as a setting |
| StackBlitz | mostly the keys of VS Code, cannot be changed | Mod S saves, Mod P opens a file, Mod J toggles the preview |
| TypeScript Playground | Monaco | Mod S copies the link, Mod Enter runs |
| JSFiddle | not checked | Ctrl Enter runs, says a third party |

- **Mod K for the search and Mod S for something useful** are what we do too.
- **Mod Enter is contested:** a new line in editors, “run” in playgrounds. Ours runs by itself.
- **CodePen's rule is a good one:** some of the browser's keys cannot be taken, and some should not be.

## Where we stand

Pressed in the app at 22833d4 or shortly before, in headless Chromium 153 on a Mac, once as it is and once with the platform set to Windows. The cursor was in `margin: 10px auto;`.

| Key | Today |
|:--|:--|
| Mod Z, Shift Mod Z, Ctrl Y | Undo, redo (from the code, not pressed) |
| Mod / | Comments lines. Shift does not matter, which helps where / is on Shift 7, as in German |
| Mod S, Mod K, Mod U | Format, search, view source |
| Tab, Shift Tab, Escape and then Tab | Indent, outdent, leave (from the code) |
| Alt ↑ ↓ on a number, color or option | Turns it, or lists the options |
| Alt ↑ ↓ elsewhere | The Mac's own: to the start or end of the paragraph |
| Mod X with nothing selected | Nothing |
| Ctrl Space | Nothing |
| Mod Enter, Mod ], Mod [, Mod D, Mod L, Shift Mod D | Not handled, so the browser gets them |

**Alt ↑ ↓ is the only conflict.** In a sample of 9 lines of CSS, it was taken at 17 of 89 positions of the cursor, on 4 lines. Everywhere else it is free for moving lines.

**Alt ↓ for the options probably comes from the select.** In the [select-only combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/) of the ARIA Authoring Practices, Alt ↓ opens the list without moving the focus or changing what is selected. Our commits and [d0024](../decisions/d0024-values.md) do not record where it is from: the knob had Alt ↑ ↓ a day earlier (2ab489e, then 34aa5d7), so it may also just follow that. Either way it is a reason to keep Alt ↓ on values with options. It says nothing about turning numbers and colors, or about Alt ↑ on a closed list. In an open list, Alt ↑ takes the option and closes it there; ours goes to the option above (from the code, not pressed).

## Suggestion

### The set

| Key | Does | |
|:--|:--|:--|
| Ctrl/⌘ Z, Shift Ctrl/⌘ Z | Undo, redo | is there |
| Tab, Shift Tab | Suggestion, Emmet or indent, outdent | is there |
| Escape, then Tab | Leave the editor | is there |
| Ctrl/⌘ / | Comment lines | is there, **show it** |
| Ctrl/⌘ S | Format | is there |
| Ctrl/⌘ K | Search and all commands | is there |
| Ctrl/⌘ U | View or hide the source | is there |
| Alt ↑ ↓ on a value | Turn it, or list its options | is there |
| **Ctrl/⌘ X, C with nothing selected** | **Cut or copy the line** | new |
| **Alt ↑ ↓ elsewhere** | **Move the line, or the selected ones** | new |
| **Ctrl Space** | **Ask for suggestions** | new here, proposed in [r0009](r0009-a11y.md) |

In this order, as each stands alone:

1. **Show Ctrl/⌘ /:** a row “Comment lines” in the search, and all keys in one table in the README.
2. **Cut and copy lines.** Pasted with nothing selected, such a line goes above the current one, as in VS Code, IntelliJ and CodeMirror. Say “Line cut” and “Line copied” to screen readers.
3. **Ctrl Space.**
4. **Move lines.** With several lines selected it always moves them. It stays inside its language. Say where the line went.

### Still to decide: one key for two things

With the cursor on `10px`, Alt ↑ would go on turning the number, and people used to VS Code would expect the line to move. The ways out:

- **The value wins (suggested).** Nothing changes for what is there, Alt ↓ still opens a list as in a select, the ring of the knob shows it, and undo takes it back.
- **Ctrl Shift ↑ ↓, and ⌃ ⌘ ↑ ↓ on a Mac,** as in Sublime Text. No conflict with values, but fewer people know them.
- **No key for moving lines.** Cut and paste does it, with item 2.

### Left out

| | Why |
|:--|:--|
| Mod D | Three meanings, and the browser's bookmark. Selecting the next match also needs several cursors, which a `<textarea>` does not have |
| Mod F, Mod G | The browser's own search. It has no replace: worth its own look, as search is used that often |
| Duplicate line, Shift Alt ↑ ↓ | Copy and paste does it. The next one to add: it shares its code with moving. On a Mac it would take selecting by paragraph |
| Delete line, Shift Mod K | Cutting does it, but replaces what is in the clipboard |
| Mod Enter | Contested, and nothing here needs to be run |
| Mod ], Mod [ | Tab does it. On a Mac they are Back and Forward in Chrome, and on a German keyboard [ and ] need Alt |
| Go to line | Dots are short. [r0009](r0009-a11y.md) had `:12` in the search |
| Two keys in a row, or a choice of keymaps | Not small |

## Not checked

- Real Windows and Linux, Firefox, Safari, and a real German keyboard. A headless browser has no keys of its own, so what each browser keeps for itself was only read up on, for Chrome and Edge.
- Ctrl Space on a Mac: macOS can use it to switch the input source, and then it does not reach the page.
- Shift ⌘ K on a Mac: `commands.ts` does not look at Shift, so it may open the search. Playwright's key did.
- What it costs in bytes. `keys.ts` is part of the start, so moving lines may belong with the arrow keys, which load on first focus.
- The keys of JSFiddle from a source of its own, and those of Replit and CodeSandbox: we could not read their pages.

## Sources

Read on 2026-12-27.

- **Studies:** [Murphy, Kersten and Findlater, 2006](https://www.cs.ubc.ca/~murphy/papers/mylar/software-eclipse-usage.pdf); [Amann, Proksch, Nadi and Mezini, 2016](https://sven-amann.de/publications/vs-in-practive-saner16.pdf); [one developer's count](https://dev.to/lukegarrigan/50-keybinds-every-intellij-user-must-know-b52)
- **VS Code:** [default keys](https://code.visualstudio.com/docs/reference/default-keybindings), and the source for [lines](https://github.com/microsoft/vscode/blob/main/src/vs/editor/contrib/linesOperations/browser/linesOperations.ts), [Mod D](https://github.com/microsoft/vscode/blob/main/src/vs/editor/contrib/multicursor/browser/multicursor.ts) and [copying without a selection](https://github.com/microsoft/vscode/blob/main/src/vs/editor/common/config/editorOptions.ts)
- **Sublime Text:** community docs for [Windows](https://docs.sublimetext.io/reference/keyboard_shortcuts_win.html) and [Mac](https://docs.sublimetext.io/reference/keyboard_shortcuts_osx.html)
- **IntelliJ:** [the default keymap](https://github.com/JetBrains/intellij-community/blob/master/platform/platform-resources/src/keymaps/%24default.xml), [the one for Mac](https://github.com/JetBrains/intellij-community/blob/master/platform/platform-resources/src/keymaps/Mac%20OS%20X%2010.5%2B.xml), [help on lines](https://www.jetbrains.com/help/idea/working-with-source-code.html), [15 shortcuts](https://blog.jetbrains.com/idea/2020/03/top-15-intellij-idea-shortcuts/)
- **CodeMirror 6:** the packages [commands](https://cdn.jsdelivr.net/npm/@codemirror/commands/dist/index.js), [search](https://cdn.jsdelivr.net/npm/@codemirror/search/dist/index.js) and [view](https://cdn.jsdelivr.net/npm/@codemirror/view/dist/index.js)
- **Ace:** [default commands](https://github.com/ajaxorg/ace/blob/master/src/commands/default_commands.js), [the option for copying](https://github.com/ajaxorg/ace/blob/master/src/editor.js)
- **Online:** CodePen's [keys](https://blog.codepen.io/documentation/key-bindings/) and [Omnibar](https://blog.codepen.io/docs/omnibar/), [StackBlitz](https://developer.stackblitz.com/docs/platform/keyboard-shortcuts), [TypeScript Playground](https://github.com/microsoft/TypeScript-Website/blob/v2/packages/playground/src/index.ts), [JSFiddle, by a third party](https://tutorialtactic.com/?p=7628)
- **Accessibility:** [select-only combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/), ARIA Authoring Practices Guide
- **Browsers:** [Chrome](https://support.google.com/chrome/answer/157179?hl=en), [Edge](https://support.microsoft.com/en-us/microsoft-edge/keyboard-shortcuts-in-microsoft-edge-50d3edab-30d9-c7e4-21ce-37fe2713cfad)
