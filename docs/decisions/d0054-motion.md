# d0054 feat(motion): surfaces glide, only what is touched springs, and nothing moves after a key

- **Status:** Accepted, not built. Open: the dots, deleting, and going to another dot, see [r0044](../research/r0044-motion.md)
- **Date:** 2027-01-01

## Context

Every transition had been made for itself. The app should feel like a modern native one, and still be a tool for coding first. [r0044](../research/r0044-motion.md) measured how iOS moves, and compared three systems in a playground.

## Decision

1. **Nothing** moves that follows a key: text, suggestions, results, errors. Also dialogs and the dots, if a shortcut opens them.
2. **`--glide`**, a spring without overshoot and 0.3 s long, for surfaces. They come from the key that opened them, do not fade in, and go in 0.13 s.
3. **`--spring`**, with its overshoot, only for what is touched: keys, knob, switch.

## Alternatives

- **Everything immediate:** the fastest, but nothing shows where a surface comes from.
- **Everything springy:** the most playful, but it takes time each time.

## Consequences

- The share dialog loses its fade, as [r0017](../research/r0017-inp.md) had found.
- Closing with a transition shows in Chromium only. Elsewhere it closes at once.
