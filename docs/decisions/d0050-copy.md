# d0050 feat(share): a modal dialog after Copy link, with a QR code

- **Status:** Accepted, the QR code was taken out on 2026-12-28, see [d0068](d0068-cut.md)
- **Date:** 2026-12-26
- **Commits:** ed8e47a, a8efdaa, 62ab6ae
- **Research:** [r0020](../research/r0020-qr.md)

## Context

A link should also get to a phone, and what followed on copying was a small popover in the bar.

## Decision

Copying happens at once. Then a modal dialog shows the link as a QR code, up to about 2,000 characters, and other ways to share. The focus begins on Close, so that Enter does not share the replay by accident.

## Alternatives

- The popover: replaced, reason not recorded.
- Denser codes, or another format of links: see the research.

## Consequences

- Dots of more than 60 to 100 lines get no code, only the hint to log in for a short link.
- Not tried with a real camera.
