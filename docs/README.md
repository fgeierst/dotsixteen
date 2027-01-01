# Docs

**How it works now:** [how it works & limits](GUIDE.md), [architecture & benchmarks](ARCHITECTURE.md), [embedding](EMBED.md), [accessibility](ACCESSIBILITY.md), [the account](ATPROTO.md), [the replay](REPLAY.md), [packed steps](STEPS.md), [security](SECURITY.md) and [known issues](KNOWN-ISSUES.md). These change with the code.

**What was new:** [GitHub Releases](https://github.com/fgeierst/dotsixteen/releases).

**Why it is like that:** decisions (`d0001`) and research (`r0001`), below. These are a record of their day.

## Writing one

- **A decision** is a choice between real alternatives that someone will ask “why?” about. Also one that was turned down, or built and taken out again. Half a page: status, date, commits, context, decision, alternatives, consequences.
- **Research** is what we measured, compared or read up on, with sources and what was not checked.
- **Title:** the number, and then like a conventional commit: `# d0004 feat(editor): …`. The file is `d0004-<a word or two>.md`.
- **Number:** the next free one, in order of the date. If `main` has taken it meanwhile, the branch that comes later changes its own before the merge.
- **When it changes:** write a new one, and set the status of the old one to `Superseded by d…`. Do not rewrite the old one, except for small additions with a date in the status.
- **Status:** `Accepted`, also with `not built` or `not merged`, `Rejected`, or `Superseded by …`. Research is `Done` or `Open`. An idea that nobody has decided on is research.
- **Say so if a reason is not recorded.** Do not make one up.
- **Add it to the list below.**

Those up to [d0038](decisions/d0038-loops.md) and [r0028](research/r0028-embed.md) were written afterwards, on 27 December 2026, from the older docs, the commits and the chats of that time.

## Decisions

| | | Status |
|:--|:--|:--|
| [d0001](decisions/d0001-playground.md) | feat(app): a small, measured playground without a server | Accepted |
| [d0002](decisions/d0002-baseline.md) | build(browsers): Baseline Newly available, without fallbacks | Accepted, confirmed on 2026-12-24 |
| [d0003](decisions/d0003-link.md) | feat(app): keep a dot in its own link | Accepted |
| [d0004](decisions/d0004-own-editor.md) | feat(editor): our own editor, a `<textarea>` over highlighted lines | Accepted |
| [d0005](decisions/d0005-undo.md) | feat(editor): our own undo, one history for the whole dot | Accepted |
| [d0006](decisions/d0006-completion.md) | feat(editor): suggestions and Emmet on Tab, loaded on first focus | Accepted |
| [d0007](decisions/d0007-inline.md) | perf(app): one HTML file, a worker, and no WebAssembly | Accepted |
| [d0008](decisions/d0008-sandbox.md) | feat(preview): dots run in a sandboxed iframe with a loop guard | Accepted |
| [d0009](decisions/d0009-budgets.md) | test(perf): speed budgets, and builds compared with each other | Accepted, also for files that load later since 2026-12-27 |
| [d0010](decisions/d0010-recent.md) | feat(storage): the last 50 dots stay in the browser | Accepted |
| [d0011](decisions/d0011-patching.md) | perf(preview): patch HTML and CSS in place, and run JS in a spare iframe | Accepted |
| [d0012](decisions/d0012-palette.md) | feat(search): one search for commands, dots and their code | Accepted |
| [d0013](decisions/d0013-tab.md) | feat(preview): the result in a tab of its own, only next to its editor | Accepted |
| [d0014](decisions/d0014-files.md) | feat(files): open and save HTML files, copy as Markdown | Accepted |
| [d0015](decisions/d0015-fuzz.md) | test(fuzz): random cases against rules that always hold | Accepted |
| [d0016](decisions/d0016-latest.md) | fix(history): Back and Forward open a dot as it is now | Accepted |
| [d0017](decisions/d0017-announce.md) | feat(a11y): only say what a screen reader would miss | Accepted |
| [d0018](decisions/d0018-sheet.md) | feat(ui): one sheet of code beside its result | Accepted |
| [d0019](decisions/d0019-keyboard.md) | feat(mobile): the browser makes room for the on-screen keyboard | Accepted |
| [d0020](decisions/d0020-name-table.md) | feat(editor): the data of the language servers, not their code | Accepted |
| [d0021](decisions/d0021-line.md) | feat(ui): one thin line of controls, with two knobs | Accepted |
| [d0022](decisions/d0022-types.md) | feat(editor): a small type engine of our own | Accepted |
| [d0023](decisions/d0023-errors.md) | feat(errors): the first error of a dot, in the heading of its language | Accepted |
| [d0024](decisions/d0024-values.md) | feat(knob): turn colors, and list the options of values | Accepted |
| [d0025](decisions/d0025-replay.md) | feat(replay): a play key that types the dot again | Accepted |
| [d0026](decisions/d0026-format.md) | feat(editor): format code with js-beautify, on Ctrl/⌘ S | Accepted, on Ctrl/⌘ S since 2026-12-26 |
| [d0027](decisions/d0027-package.md) | refactor(build): packages/dot for other pages, apps/dotsixteen for the app | Accepted |
| [d0028](decisions/d0028-dots.md) | feat(dots): delete without asking, and Fork | Accepted, Undo has another place since [d0054](decisions/d0054-motion.md) |
| [d0029](decisions/d0029-no-solid.md) | refactor(ui): no UI framework | Accepted |
| [d0030](decisions/d0030-design.md) | feat(design): a small set of colors, sizes and kinds of control | Accepted, without the bar beside the editor since 2026-12-26 |
| [d0031](decisions/d0031-order.md) | fix(a11y): the line of controls comes where it is seen | Accepted |
| [d0032](decisions/d0032-account.md) | feat(account): all dots in an AT Protocol account, after a login | Superseded by [d0052](decisions/d0052-visibility-switch.md) |
| [d0033](decisions/d0033-domain.md) | chore(deploy): dotsixteen.de, deployed by Cloudflare | Accepted; release trigger changed by [d0043](decisions/d0043-release.md) |
| [d0034](decisions/d0034-offline.md) | feat(app): a service worker that answers from its cache first | Accepted, installable since 2026-12-27, one cache per version since [d0053](decisions/d0053-version-caches.md) |
| [d0035](decisions/d0035-visitors.md) | feat(ui): an arrow hides the code, View source brings it back | Accepted, a link opens with its code since [d0056](decisions/d0056-editor-first.md) |
| [d0036](decisions/d0036-share-replay.md) | feat(share): a replay is only shared if someone asks for it | Superseded by [d0052](decisions/d0052-visibility-switch.md) |
| [d0037](decisions/d0037-pictures.md) | feat(dots): the pictures run their scripts, and zoom in | Accepted |
| [d0038](decisions/d0038-loops.md) | build(worker): our own loop guard, and acorn as it is | Accepted |
| [d0039](decisions/d0039-tab-through.md) | feat(a11y): Tab goes through the editors until something is typed | Accepted |
| [d0040](decisions/d0040-keyboard-slide.md) | fix(mobile): the app follows the screen when Safari slides the page for its keyboard | Accepted, not yet tried on a real iPhone |
| [d0041](decisions/d0041-arrows.md) | feat(mobile): Safari's ⌃ ⌄ above the keyboard go from editor to editor | Accepted, not yet tried on a real iPhone |
| [d0042](decisions/d0042-disco-preview.md) | chore(deploy): try Disco at main.dotsixteen.de | Accepted |
| [d0043](decisions/d0043-release.md) | build(release): preview each main commit and promote releases explicitly | Superseded in part by [d0051](decisions/d0051-lean-release.md) |
| [d0044](decisions/d0044-value-keys.md) | fix(a11y): keys of the knob and of the option list | Accepted, since then Alt ↑ goes to the previous option, and beside a value [d0046](decisions/d0046-alt-arrows.md) holds |
| [d0045](decisions/d0045-magnifier.md) | feat(a11y): answers where someone with a screen magnifier is looking | Accepted, not yet tried with ZoomText |
| [d0046](decisions/d0046-alt-arrows.md) | feat(editor): Alt ↑ and ↓ turn the value, and move the line elsewhere | Accepted |
| [d0047](decisions/d0047-shortcuts.md) | feat(a11y): a list of all shortcuts, and a switch to turn them off | Accepted |
| [d0048](decisions/d0048-enter.md) | feat(editor): Enter takes a suggestion too | Accepted |
| [d0049](decisions/d0049-knob-edge.md) | feat(knob): an edge like that of the keys, in place of the border | Accepted |
| [d0050](decisions/d0050-zoomtext.md) | fix(a11y): suggestions and the ring of an editor, as seen through ZoomText | Accepted, not yet tried with ZoomText again |
| [d0051](decisions/d0051-lean-release.md) | build(release): tag-driven releases on GitHub Releases, without CHANGELOG.md | Accepted |
| [d0052](decisions/d0052-visibility-switch.md) | feat(account): a per-dot switch between In your browser and Public | Accepted |
| [d0053](decisions/d0053-version-caches.md) | fix(offline): a cache for each version, and a way out of an old page | Accepted, not yet tried on a real iPhone |
| [d0054](decisions/d0054-motion.md) | feat(motion): surfaces glide, only what is touched springs, and nothing moves after a key | Accepted, not yet tried on a real phone |
| [d0055](decisions/d0055-dials.md) | feat(knob): dials slide and turn, know their ends, and mark where they began | Accepted, not yet tried on a real phone |
| [d0056](decisions/d0056-editor-first.md) | feat(ui): a dot from a link opens with its code | Accepted |

## Research

| | | Status |
|:--|:--|:--|
| [r0001](research/r0001-editors.md) | perf(editor): code editors compared | Done |
| [r0002](research/r0002-font.md) | perf(ui): what a font of our own costs | Done: not used |
| [r0003](research/r0003-codec.md) | perf(link): native compression, WebAssembly, and a worker | Done |
| [r0004](research/r0004-framework.md) | perf(ui): no framework, Solid and Svelte compared | Done, the row without one added on 2026-12-25 |
| [r0005](research/r0005-result.md) | perf(preview): from key press to result | Done |
| [r0006](research/r0006-tabs.md) | feat(preview): connect two tabs | Done |
| [r0007](research/r0007-lexicon.md) | feat(account): lexicons for snippets of code | Done |
| [r0008](research/r0008-servers.md) | feat(editor): language servers and types for better suggestions | Steps 1 and 3 are built, step 2 is not |
| [r0009](research/r0009-a11y.md) | feat(a11y): how other editors serve keyboard, screen reader and voice | Number 1 is open, 2 to 6 are built on `claude/friendly-planck-xfljb0`, not merged |
| [r0010](research/r0010-ios.md) | fix(mobile): Safari on iPhones and iPads, its keyboard and its bars | Open: look again when Safari updates |
| [r0011](research/r0011-pens.md) | test(preview): 106 pens from CodePen in the app | Done |
| [r0012](research/r0012-formatters.md) | feat(editor): code formatters compared | Done for the app, open for our own code |
| [r0013](research/r0013-names.md) | chore(name): names for the project | Open: see what is still to do |
| [r0014](research/r0014-startup.md) | perf(app): where the bytes and the time of the start go | Done |
| [r0015](research/r0015-replay-timer.md) | feat(replay): redo on a timer, and view transitions | Done |
| [r0016](research/r0016-test-time.md) | test: where the time of the tests goes | Done |
| [r0017](research/r0017-inp.md) | perf(app): how soon interactions show | Done |
| [r0018](research/r0018-steps.md) | perf(share): pack undo steps for a link | Done |
| [r0019](research/r0019-mdn-api.md) | feat(search): what MDN offers to other sites | Done |
| [r0020](research/r0020-qr.md) | feat(share): how much code fits in a QR code | Done |
| [r0021](research/r0021-release.md) | build(release): release notes, and tags from the cloud | Open: not used so far |
| [r0022](research/r0022-fragments.md) | feat(preview): Web Fragments instead of the sandbox | Done: does not fit |
| [r0023](research/r0023-parsers.md) | build(worker): parsers for JS, smaller than acorn | Done: none is |
| [r0024](research/r0024-social.md) | feat(share): images for social cards | Prototype in `bench/cards`, nothing in the app |
| [r0025](research/r0025-ideas.md) | perf(editor): ideas that did not pay off | Done |
| [r0026](research/r0026-bloat.md) | chore(app): what could be cut | Open: a recommendation, nothing is decided |
| [r0027](research/r0027-webapp-prompt.md) | chore(app): what to take from default-web-app-prompt | Done: built |
| [r0028](research/r0028-embed.md) | perf(embed): `<dot-sixteen>` from 55 to 15 kB | Done |
| [r0029](research/r0029-text-size.md) | feat(a11y): zoom and larger text on desktops, tablets and phones | Done, open on real devices |
| [r0030](research/r0030-audit.md) | fix(a11y): an audit against WCAG 2.2 AA, BITV and EN 301 549 | Done: what it found is fixed, a test with real screen readers is open |
| [r0031](research/r0031-link-length.md) | feat(share): how long a link may sensibly be | Done: built |
| [r0032](research/r0032-web-components.md) | refactor(ui): web components, with and without shadow DOM | Done: nothing to gain in the app, a slow `:has()` that it found is fixed |
| [r0033](research/r0033-containment.md) | perf(ui): more CSS containment | Open: a recommendation, nothing is decided |
| [r0034](research/r0034-shortcuts.md) | feat(editor): keyboard shortcuts of code editors, and a small set for us | Done: built, see [d0046](decisions/d0046-alt-arrows.md) and [d0047](decisions/d0047-shortcuts.md) |
| [r0035](research/r0035-macos-tests.md) | test(app): use the platform’s shortcuts in Chromium | Done |
| [r0036](research/r0036-value-keys.md) | fix(a11y): knobs and option lists by keyboard, a UX study | Done: built, see [d0044](decisions/d0044-value-keys.md) |
| [r0037](research/r0037-magnifier.md) | feat(a11y): the app through a screen magnifier | Done: A to E are built, see [d0045](decisions/d0045-magnifier.md), a test with ZoomText is open |
| [r0038](research/r0038-swatches.md) | feat(editor): a color dot before each color value | Done: built, tried and removed again |
| [r0039](research/r0039-bavarian-curriculum.md) | research(education): Bavarian LehrplanPLUS web assignments and where .16 fits | Done |
| [r0040](research/r0040-attachments-ui.md) | feat(files): UI and interaction options for JPEG and SVG attachments | Done |
| [r0041](research/r0041-elk-releases.md) | build(release): how Elk cuts releases and writes the notes | Done |
| [r0042](research/r0042-name-to-publish.md) | feat(account): naming a dot publishes it | Superseded by [d0052](decisions/d0052-visibility-switch.md) |
| [r0043](research/r0043-lean-release.md) | build(release): lean release options without CHANGELOG.md | Done: Option A built in [d0051](decisions/d0051-lean-release.md) |
| [r0044](research/r0044-motion.md) | feat(motion): how iOS moves, and a system of motion for the app | Done: built in [d0054](decisions/d0054-motion.md) |
| [r0045](research/r0045-dials.md) | feat(knob): what the dials do for hand and eye, and four kinds compared | Done: built, see [d0055](decisions/d0055-dials.md), a test on a real phone is open |
| [r0046](research/r0046-libraries.md) | perf(preview): dots with GSAP, Vue, Tailwind and eight more libraries | Done: built, open in Safari and Firefox |
