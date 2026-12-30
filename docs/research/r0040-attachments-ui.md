# r0040 feat(files): UI and interaction options for JPEG and SVG attachments

- **Status:** Done (built in `a087c4c` and `59f4d31`, using Option E1 peer sections, Pattern 1 + 2 desktop drop, and Delete A instant remove with undo)
- **Date:** 2026-12-30
- **Follow-up to:** [r0039](r0039-bavarian-curriculum.md)

How JPEG and SVG attachments sit below the code editors, accept drops from the desktop, drag cleanly into HTML as `<img>` tags, and are removed without friction.

## 1. Placement: below the editors

`.16` treats `.code-sheet` as one continuous vertical sheet of sections — `html`, `css`, `js`, and `readme.md` — separated by `0.5rem` housing seams (`--case`) and topped by sticky headings with a colored lamp. Placing attachments directly below `readme.md` reuses the same grammar with no new chrome in the top bar.

**Scrolling vs. pinned footer:** Scrolling inside `.code-sheet` keeps 100% of vertical space for code when a dot has no attachments (most dots), and avoids shrinking the editors on phones or at 200% zoom. A pinned footer would steal 3–5rem on every dot, even empty ones.

## 2. Visual options

Options A–D group attachments inside a dedicated `files` section below `readme.md`. Option E treats each attached image as its own peer `<section>` — matching `html`, `css`, `js`, and `readme.md` with no empty `files` wrapper when a dot has no attachments. All options use `tokens.css` colors, small thumbnails with a checkerboard behind transparent SVGs, and an always-visible delete affordance.

| Criterion | A · Dense rows | B · Wrapping chips | C · Mini-tiles | D · Filmstrip | E · Peer sections |
|:--|:--|:--|:--|:--|:--|
| Thumbnail size | 24 × 24 px | 20 × 20 px | 32 × 32 px | 20 × 20 px | 24 × 24 (E1) / 52 × 40 (E2) |
| Empty-dot chrome | 1 heading row | 1 heading row | 1 heading row | 1 heading row | None or 1 quiet "+ add" row |
| Long filenames at 24rem | Best (full width) | Good (wraps to own line) | Clips early (~10rem) | Clips or scrolls off | Best (full width) |
| Vertical footprint (4 files) | ~10rem | ~4.5rem | ~6.5rem | ~3rem | ~13rem (E1) / ~24rem (E2) |
| Drag & delete separation | Best (grip + right-edge ×) | Tight on touch | Good | Scroll fights drag | Best (whole heading bar) |
| Mental model fit | Code + separate files bucket | Code + token tray | Code + media grid | Code + filmstrip | Every section is a file |

### Discovery when empty (Option E)

Without a permanent `files` wrapper, three discovery options were considered below `readme.md`:

1. **Subtle dashed drop zone** — teaches drag-and-drop and gives touch/keyboard users a click target.
2. **Quiet "+ add file" section row** — matches the `3rem` heading rhythm with a hollow dashed lamp and no dashed-box noise.
3. **Zero chrome (drop + `Ctrl/⌘ K`)** — nothing below `readme.md` until a file is dropped on the page or added via the command palette. Purest UI, lowest discoverability for first-time learners.

**Chosen:** Option E1 (peer sections below `readme.md` with thumbnail, filename, size, and text-only Insert / Remove links) + page-wide drop and command palette entry.

## 3. Desktop drop

`.16` already accepts file drops anywhere on the window (`core/drops.ts`) to open `.html` files. With JPEG and SVG attachments, one drop gesture has two outcomes: **open a new dot** (`.html`) or **attach to the current dot** (`.jpg`, `.jpeg`, `.svg`).

- **Pattern 1 — Smart page-wide drop (chosen):** Drop anywhere on the page. Inspect `dataTransfer.items` on `dragover` to pick the overlay text; if MIME types are hidden during `dragover`, show neutral copy (*"Drop HTML to open, or JPEG/SVG to attach"*) and route by filename on `drop`.
- **Pattern 2 — Drop onto HTML = attach + insert (chosen):** Dropping a JPEG/SVG directly onto the HTML editor attaches it and inserts `<img src="…" alt="">` at the caret. Dropping anywhere else attaches without editing HTML.
- **Pattern 3 — Files-section drop zone only (rejected):** Fails when `files` is scrolled out of view while working at the top of HTML.

**Multi-file drops & non-drag entry:** Loop over all dropped files (teachers often provide 2–4 images at once), attach every valid JPEG/SVG, and report skipped files. Also provide `<input type="file" accept="image/jpeg,image/svg+xml" multiple>` for keyboard users and tablets.

## 4. Dragging an attached file into an editor

Because `.16`'s editor is a native `<textarea>` beneath highlighted lines, HTML5 Drag & Drop uses the browser's own text caret with no custom hit-testing.

Using a custom MIME type (`application/x-dot16-file`) lets each editor insert context-appropriate syntax as one undoable edit:

- **HTML:** `<img src="isar.jpg" alt="">` (caret placed inside `alt=""`)
- **CSS:** `url("isar.jpg")`
- **README.md:** `![](isar.jpg)` (caret inside `[]`)
- **JS:** `'isar.jpg'`

**Long-scroll & non-drag parity:** Provide an explicit **Insert** action on each file (inserts at the last caret position in HTML or end of HTML and scrolls it into view) so touchscreens, keyboard-only users, and long dots do not require dragging across the sheet.

## 5. Removal, safety & accessibility

- **Delete A — Instant remove + Undo (chosen):** Clicking Remove deletes the file immediately, announces via `ariaNotify`, and records a step in undo history so `Ctrl/⌘ Z` or turning the Time knob restores it. Consistent with `.16`'s delete-without-asking pattern.
- **Delete B — Inline two-step confirm (rejected):** First click turns into a `Remove?` button; slower when clearing test images.
- **Touch & keyboard parity:** Every drag interaction has a visible button (Add file, Insert, Remove) — never hover-only.

## 6. Constraints respected in the implementation

- **Security ([SECURITY.md](../SECURITY.md)):** Untrusted SVGs can contain `<script>`. Thumbnails in the app UI render strictly via `<img src="blob:…">` (or data URL in `<img>`) where browsers disable scripts, never as inline SVG in the app DOM. Inside the dot preview, the opaque-origin sandbox is preserved (never `allow-same-origin`).
- **Performance ([AGENTS.md](../../AGENTS.md), [r0032](r0032-web-components.md)):** Never use `:has()` on `.code-sheet` or any container holding editors; toggle explicit `data-*` attributes from TypeScript instead.
- **Storage & link budget:** Phone JPEGs can exceed 2 MB, far too large for a URL hash. Show each file's size, resize/recompress oversized JPEGs client-side, and enforce per-file and total size caps (`MAX_FILES = 5`).
