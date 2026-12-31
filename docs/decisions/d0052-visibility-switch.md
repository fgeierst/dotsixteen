# d0052 feat(account): a per-dot switch between In your browser and Public

- **Status:** Accepted
- **Date:** 2026-12-31
- **Supersedes:** [d0032](d0032-account.md), [d0036](d0036-share-replay.md)
- **Research:** [r0042](../research/r0042-name-to-publish.md)

## Context

Under [d0032](d0032-account.md), logging into an AT Protocol account made every dot in the browser public at once. Under [d0036](d0036-share-replay.md), replay history had a separate opt-in state (`sharing.ts`, a login/account checkbox, a Copy link switch, palette commands, and a `removeHistory()` sweep) because undo steps include deleted text. Together, these created a frightening login cliff and two overlapping sharing axes.

## Decision

Replace both with a single per-dot switch between **In your browser** (default) and **Public** (on AT Protocol):

- **Default local:** New dots, forks, edited copies of someone else's dot, imported HTML files, and conflict copies all start **In your browser**. Logging in leaves existing browser dots local and pulls down only the account's public dots.
- **Explicit switch in the share dialog (`.more`) and command palette:** A borderless sliding segmented control (`In your browser | Public`) lives in the Copy link dialog (0 px added to `.bar`), paired with `Make public` / `Keep only in this browser` commands in the palette. Flipping to Public while logged out invites AT Protocol login and publishes only that dot on return.
- **Replay belongs to Public:** Public dots always store their undo steps (from step 1, falling back to code-only if over 1 MB). Before flipping to Public, the switch note states explicitly: *"Includes your N earlier steps (including deleted text)."* `sharing.ts` and all separate replay toggles are removed; legacy `#dot=…&steps=…` links remain readable.
- **Live URL & quiet indicator:** Switching to Public updates the address bar to `#at=…` and lights up a quiet `● public` lamp (with a flat filament warm-up animation) at the top right of `.screen`. Browser-only dots show nothing extra on `.bar`.
- **Unpublishing confirmation:** Switching from Public back to In your browser opens a native modal `<dialog>` (*"Remove '…' from AT Protocol? Its short link will stop working. The dot stays in this browser."*), deletes the AT Protocol record, and returns the address bar to `#dot=…`.
- **Dots palette (`#dots`):** Keeps pure recency sorting and uniform muted metadata on the right: timestamps stay on line 1, and public dots show `Public · N lines` on line 2. Browser-only rows stay silent.

## Alternatives

- **Naming a dot publishes it (`r0042`):** Required removing generated titles, clearing titles when editing foreign dots or importing HTML, and special-casing duplicates and conflict copies. Decoupling visibility from naming avoids all of these.
- **A latching hardware key on `.bar`:** Risked accidental one-tap publishing/unpublishing and forced hiding `.play` on standard 393 px phones.
- **Starting public replay at the flip:** Safer against earlier deleted text, but meant most sketches crafted locally would publish with 0-step replays.

## Consequences

- `apps/dotsixteen/src/core/sharing.ts`, the login/account replay checkboxes, and `sync.ts`'s `removeHistory()` sweep are deleted.
- Browser-only dots do not sync across devices and remain in the browser on log-out (which the account dialog states explicitly).
- Logged-out users no longer create new `#dot=…&steps=…` replay links (replays require a Public dot on AT Protocol).
