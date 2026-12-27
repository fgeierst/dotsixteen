# d0022 feat(mobile): the browser makes room for the on-screen keyboard

- **Status:** Accepted
- **Date:** 2026-12-24
- **Commits:** 77451de, 735af02, 33fa986, 4511c34
- **Research:** [r0010](../research/r0010-ios.md)

## Context

Our own code guessed the height of the keyboard, and was wrong on iPads.

## Decision

`interactive-widget=resizes-content`, and no measuring. The keyboard does not change how code and result are arranged. The symbols above it show whenever an editor has the focus.

## Alternatives

- `visualViewport`: the guessing.
- The VirtualKeyboard API: not in Safari.
- JavaScript around the bug in Safari 27.3: no, we wait for the fix, see [known issues](../KNOWN-ISSUES.md).

## Consequences

- About 100 px stay empty above the keyboard on iPhones until then.
- The symbols stay if the keyboard closes but the focus does not leave.
