# d0040 fix(mobile): the app follows the screen when Safari slides the page for its keyboard

- **Status:** Accepted, not yet tried on a real iPhone
- **Date:** 2026-12-28
- **Research:** [r0010](../research/r0010-ios.md)

## Context

In Safari 27.3 about 100 pixels stayed empty above the keyboard of an iPhone, see [WebKit 332686](https://bugs.webkit.org/show_bug.cgi?id=332686). [d0019](d0019-keyboard.md) was to wait for Safari. The gap annoys too much for that.

## Decision

While somebody types, `#app` moves down by `visualViewport.pageTop` and takes `visualViewport.height`, see `keyboard.ts`. Without a slide, nothing changes. This replaces only "wait for the fix" in d0019: the browser still makes room, and nothing guesses the height of a keyboard.

## Alternatives

- Wait for Safari: the gap stays until then.
- `scrollTo(0, 0)` alone: the report gives `visualViewport.offsetTop`, which scrolling a page need not change.

## Consequences

- The dialogs, such as the search for dots, are not moved.
- Tested only with the values from the bug report: Playwright's WebKit has no on-screen keyboard.
- To remove once Safari is fixed.
