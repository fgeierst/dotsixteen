# d0069 feat(mobile): Safari's ⌃ ⌄ above the keyboard go from editor to editor

- **Status:** Accepted, not yet tried on a real iPhone
- **Date:** 2026-12-28

## Context

The arrows next to ✓ above an iPhone's keyboard were gray. By [WebKit's source](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/WebProcess/WebPage/ios/WebPageIOS.mm), `nextAssistableElement` passes by a field unless a hit test at its middle finds it, and the other editors are mostly off screen. A page cannot program the arrows.

## Decision

A field of 1 pixel at the top and one at the bottom of the sheet, between the editors in focus order. Who lands on one is sent on to the editor before or after. They are there only while an editor has the focus on a touch screen.

## Alternatives

- Keys of our own for it above the keyboard: sure to work, but a phone has no room for more of them.

## Consequences

- It depends on how Safari picks a field, which only a real iPhone shows.
- The two fields are hidden from screen readers. Tab on a tablet's keyboard can still meet them, and is sent on.
- axe flags them as `aria-hidden-focus`. The tests let that pass for these two alone.
- The jump to the next editor is not smooth. CSS alone cannot make it so: with `scroll-behavior: smooth`, Playwright's WebKit 26.6 glides when a script sets `scrollTop`, but jumps on `focus()`. Chromium glides on both. A script for it was not wanted.
