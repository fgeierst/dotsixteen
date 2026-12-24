# Accessibility

How dotfivepen works by keyboard, screen reader and voice, why it works that way, and what to keep in mind when changing it.
What other editors do, and the measurements behind these choices, are in [ACCESSIBILITY-RESEARCH.md](ACCESSIBILITY-RESEARCH.md).

**It has not been tested with real screen readers or voice control yet.** The tests check what those programs are given, not what they make of it. The [list below](#to-try-with-real-software) says what to try first.

## Keys

The same list is in the app: Ctrl K (⌘ K on a Mac), then "Help with keys and screen readers".

| To | Press |
|:--|:--|
| Leave an editor | Escape, then Tab. There is no time limit |
| Let Tab always leave the editors, or indent again | Ctrl M, also on a Mac. Ctrl Shift M works there too, as in VS Code |
| Take a suggestion, expand an Emmet abbreviation (HTML and CSS), or indent | Tab |
| Ask for suggestions | Ctrl Space. Enter then takes one, as Tab does |
| Choose or dismiss a suggestion | Arrow keys, Escape |
| Comment or uncomment lines | Ctrl / or ⌘ / |
| Undo, redo | Ctrl Z, Shift Ctrl Z, or with ⌘ |
| Search dots and commands | Ctrl K or ⌘ K. Commands only: start with `>` |
| Go to a line | In the search: `:12`, or "go to line 12" |
| Know where the cursor is | In the search: "Where am I?". The answer is beside it, and is spoken |
| Resize code and result | Arrow keys, Home and End on the divider, or "Enlarge code" in the search |

The first Tab stops on the page are skip links to the three editors and the result.
The dots are a modal dialog, and the focus goes back to where it was when they close.

Two settings are kept in this browser (`localStorage`):

| Setting | In the search | Key | Stored as |
|:--|:--|:--|:--|
| What Tab does | "Tab key moves the focus", "Tab key indents" | Ctrl M | `tab`: `moves` or `indents` |
| When suggestions open | "Suggestions only when asked for", "Suggestions while typing" | | `suggestions`: `asked` or `typing` |

While Tab moves the focus, it does nothing else: it takes no suggestion and expands no abbreviation. Ctrl Space and Enter still take suggestions.
The heading of the focused editor shows what Tab does, except where touch is the main way to point.

## By screen reader

Each editor is a native `<textarea>` with a name ("HTML code") and all of its code. The coloured lines and the line numbers are painted for the eye, and hidden from assistive technology.
There is no screen reader mode, because a web page cannot detect a screen reader, and because nothing here needs one.

The app speaks (`ariaNotify`) when:

| When | Because |
|:--|:--|
| An action has a result that is not where the focus is: copied, saved, duplicated, resized by a command | Others see it in the page |
| A key changed the text: a suggestion, Emmet, commenting, a closing tag, undo (with what changed) | Screen readers only read out what is typed |
| A key did nothing, or Tab changed its meaning | Silence sounds like a broken key, or a trap |
| Someone asked: where the cursor is, or what is on the line they went to | The line numbers are only painted |
| Something went wrong: a loop was stopped, a dot is too large to save | Once, not after every pause in typing, and again when it is over |
| The search has settled: how many results | The list gets shorter without a word |

It stays silent about indenting, about autosave, about every update of the result, and where a control says it itself.

## By voice

Names contain what is visible, and are unique. Everything works with a plain click; the search has "Enlarge code" and "Enlarge result" in place of dragging, and "Show suggestions" in place of Ctrl Space.
Dictated text arrives in one piece and is undone in one step. No shortcut is a single letter, because a stray word could press it.
Suggestions that open by themselves take the Up and Down keys. Whoever dictates "press up" may prefer them only when asked for.

## Zoomed in and high contrast

Works in a window of 320 by 256 pixels, which is 1280 by 1024 at 400%. Light and dark follow the system, or the theme chosen below the dots; high contrast and more contrast follow the system.

## When you change something

- **Keep the `<textarea>`, with all the text in it.** It is what makes reading, dictation, touch and input methods work. Editors that draw only the visible lines, or use EditContext, expose 0 to 14% of a long file.
- **Every key that traps needs a way out that loads at startup.** An exit in a chunk that arrives late is no exit. That is why Ctrl M is in `src/core/commands.ts`, and the rest loads later with the search and the suggestions.
- **Say what a script changed, not what was typed.** That is read out already.
- **Give every new control a visible name, and make it work with a click** and nothing else. If it needs dragging or a key, add a command to `src/core/palette.ts`.
- **Add new keys to the help** in `src/core/palette.ts` and to the list above.
- **Add each new view to `VIEWS` in `test/a11y.test.mjs`.** It is then checked in seven modes.

### Left out on purpose

| What | Why |
|:--|:--|
| A screen reader mode | The page cannot detect one, so people would have to find the switch before they can read |
| Sounds and built-in dictation | The system and people's own tools do this |
| Tab leaving the editors by default | Safest in a form, but in a code editor people expect it to indent |
| Tab passing by an editor that was only reached with Tab | Promising, but no editor we looked at does it. To be tried with people first |

## What it costs

| | Before | With Ctrl M, suggestions on request, the commands and the help |
|:--|--:|--:|
| Startup (gz) | 31,942 bytes | 32,189 bytes, of a budget of 32,700 |
| Suggestions (gz), loaded on the first focus | 28,308 bytes | 28,443 bytes |
| Search (gz), loaded after a second | 8,661 bytes | 10,211 bytes |
| Startup and typing times | | No change that is clear of the noise |

A browser that is asked for the text by assistive technology keeps a second copy of it. In a 50 KB dot, a key press then takes about 119 ms instead of 74 ms, on a CPU slowed down 4x.
That is the browser's work on a long `<textarea>`: an empty page with nothing but one slows down as much. Small dots do not notice (3 ms at 1 KB).
`npm run perf` measures this as "with a screen reader", and CI has a budget for it.

## How it is tested

`npm test` checks all of the above in Chromium. Every test of the app ends with a check by axe; `test/a11y.test.mjs` opens every view in seven modes, and walks through the keyboard flows, where after each key the focus must be visible, marked and named.

### To try with real software

Not done yet. Most useful first:

- [ ] NVDA with Firefox and Chrome, and VoiceOver with Safari: read a dot of 50 lines by line, word and character; undo; go to a line; ask "Where am I?".
- [ ] Is it clear on arriving in an editor how to leave it, and is it said too often?
- [ ] Ctrl M and Ctrl Space: does a screen reader, a browser or the system take them first? macOS can use Ctrl Space to switch input sources; "Show suggestions" in the search is the other way.
- [ ] Suggestions that open while typing: helpful, or in the way of the arrow keys?
- [ ] Voice Control on a Mac, Voice Access on Windows, and Talon: dictate a line, correct a word, choose a suggestion, run a command by its name.
- [ ] A 50 KB dot with a screen reader on: is typing still quick enough?
