# How it works

## Using dotsixteen

- **The code** is one sheet that scrolls from HTML to CSS to JS. The arrow on the divider hides the code, to where it points, and the result has the page to itself. The divider is then a key at the bottom left, “View source”: a click brings the code back. Dragging the divider resizes both; all the way over the code hides that too, and “View source” can be pulled as well. With the keyboard, Enter on the divider does the same, and so does Ctrl U (⌘ U on a Mac) from anywhere but inside the result.
- **The arrow keys** go through the languages as if they were one text: ↓ in the last line leads to the first line of the next language, and from the very bottom back to the top. ↑ does the reverse.
- **Alt ↑ and ↓** move the line, or the selected ones, within their language. With the cursor on a number, a color or a value with options, they turn or list that instead.
- **Ctrl X** (⌘ X on a Mac) with nothing selected cuts the line. Pasted with nothing selected, it goes above the line with the cursor.
- **Ctrl Space** lists suggestions before anything is typed.
- **Long lines** go on in the next row, so the code never scrolls sideways.
- **The time knob** is undo and redo: slide it left or right, turn it in a circle, or use the arrow keys. A click undoes one step.
- **The play key** next to it types the dot again from its first step, in the code and the result. It changes nothing that is saved: Escape goes back, and turning the knob goes on from the step that is shown. Code that calls `alert` or `fetch` only runs at the end. More in [REPLAY.md](REPLAY.md).
- **Numbers and colors** in the code are underlined. Click one, and it is on a knob at the end of its line, or close to it in a long line: drag that to the right or up, or in a circle around it. Quick moves take bigger steps; Shift makes them ten times as big, and Alt a tenth. A click on its right half is one step up, on its left half one down, and Escape takes back a drag that still goes on. A small stroke at its edge marks where the value was at first. `opacity` stops at 0 and 1, and what cannot be negative in CSS at 0. For `opacity` and for degrees, the dot on the knob points at the value. Alt ↑ and ↓ do the same for the one at the cursor. In CSS, a color like `#abc` goes around the color wheel, or gets lighter and darker if it is gray. Its knob has a ring of dots with the colors to come. The knob goes when the cursor leaves the value. It stays where it is while it turns, until a longer value needs the room; at the edge it goes below the line. One like `pink` becomes the next named color, in the order of the wheel. A whole turn is one step to undo, and so are several of the same value with less than a second between them.
- **Values with options**, such as `flex` in `display: flex` or `email` in `type="email"`, have a thinner line. A click, or Alt ↑ or ↓ at the cursor, lists the options; the arrow keys, with Alt or without, try them out in the result, and Escape or undo takes that back. Typing the first letters finds one. Only where the value is that one word: not in shorthands such as `border: 1px solid`.
- **Errors** of the dot are in the heading of their language, 500 ms after the last key, and the number of the line is marked. Only the first one, as the others often follow from it. A click goes there and shows the whole message. It goes as soon as its line is edited. Errors in scripts of the HTML have no line number.
- **The result** reaches the edges of the window. Shown alone, it has the page to itself. The browser's own bars, where they take a color from the page, get the color of the app.
- **A link** from someone else opens on its result. At its bottom are only the logo, which opens the dots, and “View source” beside it, which brings the code. If its replay is shared, there is also “Replay”. With your own dots there is no logo, and “Replay” is there as soon as there is something to replay. What you change is your own copy. Your own dots open on the code, with the cursor where you left it.
- **Format code**, in the search, tidies up HTML, CSS and JS, as one step to undo. Ctrl S (⌘ S on a Mac) does it at once; dots save themselves, so the key is free. Only indentation, spaces and line breaks change; quotes, semicolons and long lines stay as you wrote them. In HTML, a line break between two elements can show as a gap if CSS puts them side by side.
- **Copy link** copies at once. What follows has a switch, “Share replay”: with it the undo steps of this dot go along, and others can replay it. **They also show what you deleted**, so it is off at first. Each dot remembers it. The first edit of someone else's dot begins steps of one's own. More in [STEPS.md](STEPS.md). From 2,000 characters on (60 to 100 lines of code) it says that some chats may not take the link. It then offers other ways to share: another app, the result in a new tab, an HTML file, or Markdown.
- **Log in with AT Protocol**, below the dots, keeps all dots in your own account, such as the one you have with Bluesky. You find them on every device, and Copy link gives a short link that always shows the dot as it is now. **All your dots are public then.** Without it, they stay in your browser as before.
- **readme.md** is for notes about the dot, in Markdown. It is saved in the link and in files, there as a comment in the head, but it is not part of the page, and it is not rendered. Copy as Markdown puts it above the code.
- **Without a connection** all works as with one, from the second after the first visit on: the app is kept in the browser, and so are the dots. When a new version has downloaded, **Update** beside the version installs it and reloads the tab. If all tabs close, the update shows the next time the app opens. With an account, edits go there once you are back online. Browsers can also install it, with an icon and a window of its own.
- **Saving** is silent. The display only speaks up when there is something to know, such as a link that is too long. Beside the title are the lines of code, where there is room.
- **On a touch screen** the time knob and the symbols that the language needs are above the on-screen keyboard. They show while an editor has the focus, as many as fit at the size of an iPhone's own keys. On a phone, suggestions take the place of the symbols. A tap on a number or a color opens its knob and not the keyboard. The keyboard does not change how code and result are arranged.

## Dots and search

The logo, or Ctrl K (⌘ K on a Mac), opens the dots over the code, and in a tall window over the result too. The page behind them stays as it is, and so does the line with the controls. The cross in place of the logo, Escape, Ctrl K or a click outside lead back.
Each dot is a row with its picture, its title, when it was last edited and its lines of code (HTML, CSS and JS, without blank lines), the same before a search as in its results. The one that is open says so.
Above them are New dot and the three commands used last.
Delete, below its title, deletes a dot, and Undo in its place brings it back, with its undo steps, until the dots are closed. Deleting the dot that is open leads to a new one; Back returns to it, because its link is still in the history of the tab.
The search goes through the dots, by title and by code, and all commands. Start with `>` for commands only.
Enter opens or runs the selected one; Ctrl or ⌘ Enter opens a dot in a new tab. Opened again with the keys within 90 seconds, also after switching dots, the search is as you left it. The shortcut does not work while the focus is inside the result, because that is a page of its own.
Below the dots are the theme, which follows your device unless you choose one, and Open a file.

## Keyboard shortcuts

“Keyboard shortcuts”, in the search and below the dots, lists them in the app. A switch there turns off all but the last five, in all dots: a screen reader, the browser or the system may need the same keys, and then gets them. The logo opens the search either way.

| Windows, Linux | Mac | |
|:--|:--|:--|
| Ctrl K | ⌘ K | Dots and search |
| Ctrl U | ⌘ U | View or hide source |
| Ctrl S | ⌘ S | Format code |
| Ctrl / or Ctrl # | ⌘ / or ⌘ # | Comment lines |
| Ctrl X | ⌘ X | Cut the line, with nothing selected |
| Alt ↑ ↓ | Alt ↑ ↓ | Move lines, or on a value turn it or list its options. Shift turns by ten steps |
| Ctrl Space | Ctrl Space | Suggestions |
| Ctrl Enter | ⌘ Enter | In the search: open a dot in a new tab |
| Ctrl Z | ⌘ Z | Undo |
| Shift Ctrl Z or Ctrl Y | ⇧ ⌘ Z or Ctrl Y | Redo |
| Tab or Enter | Tab or Enter | Take a suggestion |
| Tab | Tab | Expand an abbreviation or indent |
| Shift Tab | Shift Tab | Outdent |
| Escape, then Tab | Escape, then Tab | Leave an editor |

## Limits

- **A prototype:** tested automatically in Chromium only.
- **Links** hold about 1 MB, which is several megabytes of code. Some chat and mail apps cut off long links, so the app warns from 8 kB (about 15 kB of code).
- **Recent dots:** the last 50 dots edited in this browser are kept, each with its undo steps and where the cursor was. Undo goes back 10,000 steps. When storage is full, the undo steps of the oldest dots go first, and then the dots. The link stays the real copy. New versions keep reading what older ones stored.
- **Dots in an account** are public, and links to them need the server of that account. A dot can have up to 1 MB of code there, not compressed. See [how the account works](ATPROTO.md).
- **HTML edits** show at once, but new elements only react after the script has run again, 150 ms later. That resets the dot's state; dots without scripts keep it.
- **Pictures of dots** show them after their first 1.5 seconds. They cannot load data, so a dot that does shows how it looks without it.
- **Open result in a new tab** shows only the result, full page, and follows your edits. It needs the editor open in the same browser: its link holds no code, so it cannot be used to show others a full-page fake under this domain. Share dots with Copy link. While that tab is open the dot runs in both, so `alert` and `fetch` happen twice. Opening another dot in the editor leaves it at its last result.
- **Offline**, dots that load something from elsewhere, such as a library from a CDN, go without it. Links to a dot in someone's account cannot be opened, unless it is your own and in this browser.
- **Forks** are separate dots: Fork keeps the original in the recent dots, and Back returns to it. A fork begins its own undo steps. The last number in the title counts up, and a title without one gets a 2.
- **Files:** Open a file, below the dots, (or dropping one on the page) opens it as a new dot; the one before stays in the recent dots. All inline styles and scripts move to the CSS and JS, and scripts then run at the end of the page. Those that cannot move, such as a module with imports next to other scripts, stay in the HTML. Files that the page refers to by a relative path are not loaded.
- **Libraries** such as GSAP, Vue, Tailwind, p5.js, Alpine, Lit, Three.js, D3, Chart.js, Leaflet and Tone.js work from a CDN: as a `<script src>` in the HTML, as an `import` in the JS, or with an import map in the HTML. Tailwind's `@theme` and `@apply` go into a `<style type="text/tailwindcss">` in the HTML, because the CSS of a dot is a plain stylesheet.
- **Modules:** JS that imports, exports or awaits at the top level runs as a module. As in any module, its functions are then unknown to `onclick="…"` in the HTML.
- **Security:** dots run in an iframe with an opaque origin and cannot reach the app or its storage. Do not add `allow-same-origin` to it. The rest is in [SECURITY.md](SECURITY.md).
- **Storage:** `localStorage` and the like throw an error in dots, see [known issues](KNOWN-ISSUES.md).
- **Loops** in the JS stop after one second without a pause. Scripts written into the HTML are not guarded.
- **Browsers:** we build for [Baseline](https://web.dev/baseline) Newly available: what the current versions of all major browsers have is used without fallbacks (`field-sizing`, `Uint8Array.toBase64`, and `interactive-widget`, which needs Safari 27.3). Only `ariaNotify` has one, because Safari lacks it.
