# d0067 feat(share): say that some chats may not take a long link

- **Status:** Accepted, from 2,000 characters on since the QR code was taken out, see [d0068](d0068-cut.md)
- **Date:** 2026-12-28
- **Research:** [r0031](../research/r0031-link-length.md)

## Context

Some chats take less than the 8,000 characters from which the app warns, such as Discord with 2,000.

## Decision

Where Copy link says that a link is too long for a QR code, at about 2,000 characters, it also says that some chats may not take it. The warning stays at 8,000 and the maximum at 1,000,000.

## Alternatives

- Warn from 2,000 in the bar too: dots of 60 lines would get a warning, and they work in most places.

## Consequences

- The note follows the size of the QR code. A link of 2,000 to 2,070 characters may still get a code and no note.
