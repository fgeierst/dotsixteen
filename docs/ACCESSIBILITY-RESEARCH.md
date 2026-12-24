# Accessible code editing: what other editors do, and what dotfive should do

24 December 2026

> Written before the changes it recommends, on commit c71e2d0, so "today" means then. Recommendations 2 to 6 have been built since;
> [ACCESSIBILITY.md](ACCESSIBILITY.md) says how dotfivepen works now. Number 1, testing with real people, is still open.

## Summary

**dotfive already stands on a better base than Monaco, CodeMirror or Ace: keep the real textarea and add four small things around it.** In a throwaway prototype all four cost 143 bytes of startup, out of 758 bytes still free in the budget.

- **Monaco and VS Code share an editor, not its accessibility.** In a web page in Chromium, Monaco's default setup gave a screen reader none of a 19,980-character document. VS Code's desktop app detects the screen reader and switches the text on. The help dialog, position announcement and sounds are VS Code code that Monaco does not ship.
- **A plain textarea beats both at reading.** dotfive exposes the whole document, always, with no mode to find.
- **That has a price at large sizes.** With the browser's accessibility tree on, a key in a 50 KB document takes about 77 ms in dotfive instead of 46 ms. At 1 KB the difference is 3 ms.
- **The gaps are in what surrounds the text:** no lasting switch for the Tab key, no way to ask "where am I?", and suggestions that cannot be turned off or called up.
- **No real screen reader or voice control was used, here or in dotfive's own tests so far.** That session is the most valuable next step, ahead of any code.

## Where dotfive stands today

dotfive covers the hard parts already: a native text field, a labelled way out, and spoken feedback for changes a script makes. The gaps are smaller comforts that VS Code users will expect.

| Need | What dotfive does | Gap |
| --- | --- | --- |
| Read the code | A real `<textarea>` holds the whole text; the coloured lines behind it are hidden from assistive technology ([editor.ts](https://github.com/fgeierst/dotfivepen/blob/c71e2d0/src/editor/editor.ts)) | Slower typing in very large dots |
| Know which field | Fields are named "HTML code", "CSS code", "JS code" and describe the way out | None found |
| Leave the editor | Escape, then Tab, with no time limit; shown in the heading and announced ([keys.ts](https://github.com/fgeierst/dotfivepen/blob/c71e2d0/src/editor/keys.ts)) | Must be repeated for every field, every time |
| Suggestions | A listbox with the active option exposed; options can be clicked ([complete.ts](https://github.com/fgeierst/dotfivepen/blob/c71e2d0/src/editor/complete.ts)) | No off switch, no key to open it. While open, it takes the Up and Down keys |
| Hear what changed | Undo, comment, auto-closed tag and Emmet expansion are announced | No "where am I?" on request |
| Speak commands | Skip links, a command palette and buttons whose names match their labels ([palette.ts](https://github.com/fgeierst/dotfivepen/blob/c71e2d0/src/core/palette.ts)) | No "go to line" |

The suggestion gap is easy to run into. After typing or dictating `cons`, the list opens by itself, and pressing Up moves through the list instead of to the line above.

## How editors hand text to assistive technology

How an editor stores its text decides most of its accessibility, because a screen reader and voice control only see what is in the page.

![Four ways to build a code editor. A text field on top exposes the whole text (dotfive, code-input, prism-code-editor). Editable page text exposes the lines near the screen (CodeMirror 6). A tiny hidden field exposes the current line or page (Ace, and Monaco in non-Chromium browsers). EditContext exposes nothing until screen reader mode is on (Monaco and VS Code).](accessibility-research/architectures.png)

*Schematic, from the source of each editor.*

The further right, the more the editor must rebuild by hand what a textarea gives for free. VS Code spends 4,483 lines on this layer alone ([editContext folder](https://github.com/microsoft/vscode/tree/dd131e0a25ea0aba8eff7aeb305bde323beeed40/src/vs/editor/browser/controller/editContext)).

![Bar chart: Monaco as shipped hands a screen reader none of the document. The values are in the table below.](accessibility-research/text-exposed.png)

*Own measurement, Chromium 159, 24 December 2026.*

Characters in the browser's accessibility tree, of a 19,980-character file with the cursor in the middle:

| Editor | Characters | Share |
|:--|--:|--:|
| Plain textarea, dotfive, code-input, prism-code-editor, CodeJar | 19,980 | 100% |
| CodeMirror 6 | 2,863 | 14% |
| Monaco, `accessibilitySupport: 'on'` | 1,000 | 5% |
| Ace | 62 | 0.3% |
| Monaco as shipped | 0 | 0% |

CodeJar's full score is misleading: its text has no role and no name, so a screen reader is not told it is an editor.

## Keyboard: getting out is a solved problem, with two conventions

Editors agree on two exits: Escape followed by Tab, and Ctrl+M as a lasting switch. dotfive has the first and lacks the second.

| Editor | Tab key | Escape, then Tab | Ctrl+M switch | How a user finds out |
| --- | --- | --- | --- | --- |
| dotfive | Indents | Leaves, no time limit | No | Shown in the heading, described and spoken |
| code-input | Indents | Leaves, no time limit | No | Note on screen for keyboard users, described |
| prism-code-editor | Indents | Leaves, no time limit | Yes | Nothing in the page |
| CodeMirror 6 | Leaves, unless the page turns indenting on | Leaves within 2 seconds | Yes | Nothing; its docs ask the page's author to say so |
| VS Code (source only) | Indents | Stays | Yes | Spoken, status bar, help dialog |
| Monaco, full build | Indents | Stays | Yes | Spoken once pressed; nothing before |
| Monaco, small build | Indents | Stays | Missing: **keyboard trap** | Nothing |
| Ace, default | Indents | Stays | No: **keyboard trap** | Nothing |
| Ace, `enableKeyboardAccessibility` | Indents | Leaves | No | "Press Escape to exit" in the name |
| CodeJar | Indents | Stays | No: **keyboard trap** | Nothing |

WCAG accepts either exit, but asks that users are told about any that is not standard ([No Keyboard Trap](https://github.com/w3c/wcag/blob/main/understanding/20/no-keyboard-trap.html)). Three details matter for dotfive:

- **A time limit hurts.** With CodeMirror, waiting three seconds between Escape and Tab changed the text instead of leaving. dotfive has no limit and should keep it that way.
- **Three editors in a row make Escape repetitive.** dotfive has HTML, CSS and JS fields. A lasting switch lets someone Tab through all three, and Ctrl+M (Ctrl+Shift+M on a Mac) is the key they may already know from [VS Code](https://github.com/microsoft/vscode-docs/blob/main/docs/configure/accessibility/accessibility.md).
- **Small Monaco builds lose the switch silently.** The command is imported by `editor.main.js` and not by `editor.api.js`. Leaving code out to save bytes can remove the exit, so dotfive's exit belongs in the startup code.

The [CodeMirror docs](https://github.com/codemirror/website/blob/main/site/examples/tab/index.md) go further and leave Tab alone by default. That suits a form field; in a code playground, people expect Tab to indent.

## Screen readers: VS Code knows one is running, Monaco does not

Monaco's reputation comes from VS Code, but the parts that earn it are not in the package.

![VS Code and Monaco share the editor core, but not the layers above it. The table below says the same.](accessibility-research/vscode-monaco.png)

*VS Code 1.152 source and monaco-editor 0.58.0 package.*

| | VS Code desktop | Monaco in a web page |
|:--|:--|:--|
| Help and feedback | Accessibility help (Alt+F1), announce cursor position (Ctrl+Alt+Shift+G), Accessible View, 39 signals as sound or announcement, dictation | Not shipped. The page that embeds it must build them |
| Screen reader detection | The operating system tells the app, and the app tells the editor. Users can also switch it by hand | Not possible. The page must offer a setting for `accessibilitySupport` |
| So the text | is written into the page | stays empty by default |
| Shared core | Keyboard editing, the Ctrl+M switch, live announcements, EditContext input, a page of up to 500 lines for a known screen reader | The same |

The switch is one line of source. The text is copied into the page only when support is `Enabled`; otherwise the element is emptied ([screenReaderContentSimple.ts](https://github.com/microsoft/vscode/blob/dd131e0a25ea0aba8eff7aeb305bde323beeed40/src/vs/editor/browser/controller/editContext/native/screenReaderContentSimple.ts)). On the web it starts as `Unknown` and nothing changes it. Monaco's own [guide for integrators](https://github.com/Microsoft/monaco-editor/wiki/Accessibility-Guide-for-Integrators) tells pages to set it to `on` from a user setting. Even then, version 0.58 exposed only 1,000 characters around the cursor.

**dotfive should not copy this mode.** A browser page cannot detect a screen reader, so a mode is a switch the user must find before they can read the page that explains it. A textarea needs none.

### What the full text costs

VS Code limits its page because "Chromium handles very poorly" long text in a field ([screenReaderUtils.ts](https://github.com/microsoft/vscode/blob/dd131e0a25ea0aba8eff7aeb305bde323beeed40/src/vs/editor/browser/controller/editContext/screenReaderUtils.ts)). That holds for dotfive too, but only for large files.

![Chart: at 50 KB, typing in a full-text field gets slower once assistive technology listens, and CodeMirror and Monaco stay the same. The values are in the table below.](accessibility-research/typing-cost.png)

*Own measurement: median of 3 runs of 13 keys each, 50,000-byte script, Chromium 159.*

Milliseconds of work per key, with the processor slowed down 4x:

| Editor | Accessibility tree off | On |
|:--|--:|--:|
| Plain textarea | 37 | 71 |
| dotfive | 46 | 77 |
| CodeMirror 6 | 48 | 50 |
| Monaco | 83 | 83 |
| Monaco, `accessibilitySupport: 'on'` | 91 | 91 |

At 1 KB, dotfive goes from 17 to 21 ms per key. The plain textarea rises just as much at 50 KB, so the cost is the browser's and not dotfive's code. Dots are usually small; this is worth watching, not redesigning.

### What the smaller editors do well

- **CodeMirror 6** has a small announcement channel that extensions use. Its search speaks "current match" and the line number. Its text field has no name until the page sets one.
- **Ace** lets screen reader users read the gutter with arrow keys, but only behind an option that is off by default.
- **code-input** tells keyboard users the current meaning of Tab in the field's description, and hides the note from mouse users.

## Voice control: a real text field does most of the work

Voice software needs three things from an editor: names it can call, text it can read back, and commands it can speak. dotfive has the first two and most of the third.

| Voice task | What the software does | Result in dotfive | Elsewhere |
| --- | --- | --- | --- |
| Dictate a phrase | Inserts many characters at once, not key by key | Arrives unchanged; one undo removes it | Arrives unchanged everywhere. In CodeJar and Monaco, four undos did not restore the text |
| Fit spacing and capitals | [Talon](https://github.com/talonhub/community/blob/main/core/text/text_and_dictation.py) can select two words back and copy them | Returns both words, text unchanged | Same in all but Ace, which returned one word |
| "Click JS code" | Looks for a control with that name | Field is named and as large as it looks | Monaco's field measured 0 × 19 px, Ace's 3 × 1 px |
| Resize the panes | Cannot drag easily | "Enlarge code" and "Enlarge result" commands | Not compared |

What VS Code adds is commands. Everything has a name in its Command Palette, and Talon's community scripts drive it through a [VS Code-specific command client](https://github.com/talonhub/community/tree/main/apps/vscode). It also has its own dictation; in the web version, that [streams audio to a Microsoft service](https://github.com/microsoft/vscode-docs/blob/main/docs/configure/accessibility/voice.md). dotfive's palette is the equivalent of the first. The second belongs to the operating system.

WCAG gives two rules to keep:

- **Visible words must be in the control's name** ([Label in Name](https://github.com/w3c/wcag/blob/main/understanding/21/label-in-name.html)). People say what they see.
- **No single-letter shortcuts** outside text fields ([Character Key Shortcuts](https://github.com/w3c/wcag/blob/main/understanding/21/character-key-shortcuts.html)). A stray word can trigger them. dotfive's shortcuts all use Ctrl, ⌘ or Escape.

One snag remains. Dictating `cons` opens the suggestions unasked, and a spoken "press up" then moves in the list, not in the code.

## What accessibility costs in bytes

The useful parts are cheap; the heavy parts are the ones dotfive does not need. dotfive has 758 bytes of its startup budget left, so the additions were built in a copy of the repository and weighed.

![Bar chart: the additions use 143 of the 758 startup bytes still free. The values are in the table below.](accessibility-research/bytes.png)

*Own prototype on commit c71e2d0, sizes counted the way bench/perf.mjs counts them.*

| Addition | Bytes at startup | When first used |
|:--|--:|--:|
| Tab switch, Ctrl+M | 112 | 22 |
| Suggestions on request | -1 | 79 |
| Position, go to line, help | 32 | 566 |
| **Together** | **143** | **667** |

The one part that must load at startup is the Tab switch: an exit that arrives late is no exit. Everything else fits in files dotfive already loads on demand. The prototype passed all 162 checks of dotfive's accessibility test file, which does not cover the new keys yet.

Replacing the editor is out of reach. dotfive's own benchmark lists 161 kB for CodeMirror 6 and 710 kB for a small Monaco build, against 8.8 kB for its own editor ([PERFORMANCE.md](https://github.com/fgeierst/dotfivepen/blob/c71e2d0/docs/PERFORMANCE.md)).

## Recommendations for dotfive

Test with real people first, then add four things, in this order. Bytes are from the prototype.

| # | Do this | Why | Startup | On demand |
| --- | --- | --- | --- | --- |
| 1 | One session each with NVDA, VoiceOver, and Voice Control or Talon | Everything here is what software is given, not what people experience | 0 | 0 |
| 2 | Ctrl+M (Mac: Ctrl+Shift+M) makes Tab move focus until pressed again; say it and show it in the heading | Known from VS Code; ends repeated Escapes across three editors | 112 | 22 |
| 3 | Ctrl+Space opens suggestions, and a setting stops them opening by themselves | The list takes Up and Down from people reading or dictating. VS Code's docs suggest [the same switch](https://github.com/microsoft/vscode-docs/blob/main/docs/configure/accessibility/accessibility.md) | 0 | 79 |
| 4 | Palette commands "Where am I?" and `:12` for "go to line" | Line numbers are drawn for the eye only, so a listener cannot find the line that a browser console error names | 32 with 5 | 566 with 5 |
| 5 | A "Keyboard and screen reader help" entry in the palette | Monaco and CodeMirror have good keys that nobody is told about | see 4 | see 4 |
| 6 | Add a benchmark run with the accessibility tree switched on | Today's benchmark cannot see the slowdown at 50 KB | 0 | 0 |

![Tab key states. By default Tab indents. Escape makes the next Tab leave; any other key goes back. New: Ctrl+M makes Tab always move the focus, in all editors, until Ctrl+M is pressed again.](accessibility-research/tab-states.png)

*Proposed Tab key behaviour; blue is new.*

### Keep as it is

- The textarea with the full text. It is dotfive's best accessibility feature.
- Escape, then Tab, without a time limit.
- Announcing only what a script changed. Typing already gets read out.

### Leave out

- **A screen reader mode.** The page cannot detect one, and dotfive needs none.
- **EditContext or drawing only visible lines.** Both would save time at 50 KB and hide most of the text.
- **Sound signals and built-in dictation.** The operating system and the user's own tools do this.
- **Tab leaving by default.** It is the safest choice for a form, but not what people expect in a code editor.

### Worth trying with users

Let the first Tab pass through when someone arrived by Tab and has not typed yet. dotfive already notices this moment and says how to leave. No editor examined here does it, so it needs a test before it ships. Also check Ctrl+M against shortcuts of the browsers and screen readers in that session.

## How this was checked, and what was not

Every statement about an editor comes from its source or from a run in Chromium 159; where the two can differ, the text says which.

**Measured.** Each editor got the same script of about 20,000 characters with the cursor in the middle. A script read the browser's accessibility tree, pressed the exit keys, inserted text the way dictation does, and recorded live announcements.

**Not tested**

- No screen reader, voice software or person with a disability was involved.
- Only Chromium was run. In browsers without EditContext, Monaco falls back to a hidden textarea; forcing that path exposed 1,000 characters.
- VS Code itself was read, not run.
- The typing times come from two browsers running side by side in a cloud container. Compare them with each other, not with other benchmarks.
- The prototype is a throwaway copy. Its new keys were tried by script; nothing was changed in the repository.
- The search turned up no published head-to-head comparison of these editors with assistive technology.

### Versions and sources

| Source | Version read |
| --- | --- |
| [VS Code](https://github.com/microsoft/vscode/tree/dd131e0a25ea0aba8eff7aeb305bde323beeed40) | 1.152.0, commit dd131e0 |
| [monaco-editor](https://github.com/microsoft/monaco-editor) and its [accessibility guide](https://github.com/Microsoft/monaco-editor/wiki/Monaco-Editor-Accessibility-Guide) | 0.58.0 |
| [CodeMirror](https://github.com/codemirror/website) | view 6.44.4, commands 6.11.2, autocomplete 6.20.4, search 6.7.3 |
| [Ace](https://github.com/ajaxorg/ace-builds) | 1.45.2 |
| [code-input](https://github.com/WebCoder49/code-input) | 2.10.1 |
| [prism-code-editor](https://github.com/jonpyt/prism-code-editor) | 5.4.1 |
| [CodeJar](https://github.com/antonmedv/codejar) | 5.0.0 |
| [VS Code docs](https://github.com/microsoft/vscode-docs) | commit 98fd20e, accessibility page dated 15 December 2026 |
| [WCAG, Understanding documents](https://github.com/w3c/wcag) | commit d319a6c |
| [Talon community scripts](https://github.com/talonhub/community) | commit 9ee6baa |
| [dotfive](https://github.com/fgeierst/dotfivepen/tree/c71e2d0) | commit c71e2d0 |
