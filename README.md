# dotfivepen

A small, fast HTML/CSS/JS playground: three editors on the left, the live result on the right.
A dot is stored in its own link, so there is no server and no account.

```sh
npm install
npm run dev      # develop
npm run build    # static site in dist/
npm test         # both UIs, in Chromium
npm run perf     # check the performance budgets
npm run perf:ui  # compare Solid with Svelte
npm run deploy   # build and upload to Cloudflare
```

`dist/` works on any static host at the root of a domain.

## How it works

| Where | What |
|:--|:--|
| `src/editor` | The code editor: a native `<textarea>` with highlighted lines painted below it |
| `src/editor/complete.ts` | Suggestions and [Emmet](https://docs.emmet.io) on Tab; loads when an editor is first focused |
| `src/core/session.ts` | What happens after an edit: render, save |
| `src/core/preview.ts` | The sandboxed result; double buffered, and CSS applies without a reload |
| `src/core/worker.ts` | Off the main thread: packing the link, and stopping endless loops |
| `src/core/store.ts` | Loading and saving. **A server would go here** |
| `src/core/dots.ts` | The recent dots and their undo steps, in `localStorage` |
| `src/editor/history.ts` | Undo and redo: one stack per dot, across its three editors |
| `src/core/layout.ts` | Resizable and collapsible panes |
| `src/solid`, `src/svelte` | The same UI twice. Solid ships, because it measured faster |

Why it is built this way, with numbers: [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

## Good to know

- **Links** hold about 1 MB, which is several megabytes of code. Some chat and mail apps cut off long links, so the app warns from 8 kB (about 15 kB of code).
- **Recent dots:** the logo opens the last 50 dots edited in this browser, each with its undo steps. When storage is full, the oldest go first. The link stays the real copy.
- **Security:** dots run in an iframe with an opaque origin and cannot reach the app or its storage. Do not add `allow-same-origin` to it.
- **Loops** in the JS pane stop after one second without a pause. Scripts written into the HTML pane are not guarded.
- **Browsers:** uses features that became [Baseline](https://web.dev/baseline) up to September 2026 (`ariaNotify`, `field-sizing`, `Uint8Array.toBase64`), without fallbacks.

## Accessibility

Editors are labelled native text fields. Tab accepts a suggestion, expands an Emmet abbreviation (HTML and CSS) or indents; press Escape and then Tab to leave an editor.
Suggestions are an ARIA listbox: arrow keys choose, Escape closes.
Panes collapse with the button in their heading, and resize by dragging or with the arrow keys, Home and End on the divider.
Announcements are limited to results you asked for and problems. Light, dark and high contrast modes follow the system.
Automated checks (axe, keyboard) run in `npm test`; it has not been tested with real screen readers yet.
