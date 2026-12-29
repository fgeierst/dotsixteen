# d0071 fix(a11y): show the value shortcut at the caret

- **Status:** Accepted. Since 2026-12-29 the heading shows one hint at a time: on a value the shortcut takes the place of the way out. The outline is gone since then: the user did not want it around the value
- **Date:** 2026-12-28

## Context

The underline invites a click, but moving the caret onto a value gives no clue about Alt and the arrow keys. The knob's tooltip only appears once the value is already on it.

## Decision

Outline the value at the caret and show its shortcut in the editor heading, alongside the way out when Tab indents. Describe the shortcuts on the editors and announce the relevant one when the caret enters a value.

## Alternatives

- Keep the shortcut in the knob's tooltip, where it is only discoverable after opening the knob.

## Consequences

- Alt with either vertical arrow turns a number or color, or opens a list for a value with options. Adding Shift turns by ten steps.
- Moving within the same value does not repeat the announcement.
