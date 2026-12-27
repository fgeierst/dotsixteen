# d0064 feat(a11y): no size of its own for the code

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

Since [d0063](d0063-text-size.md) the code could be 100 to 200% as large as the other text, with a select next to Theme and the commands “Larger code” and “Smaller code”.

## Decision

Take it out again: the select, the commands and what was stored. The reason is not recorded.

## Alternatives

- Keep it, as one more setting.

## Consequences

- The code is as large as the browser, its zoom and the phone make it. The rest of d0063 stays.
- Someone who had chosen a size gets 100% again. The old value stays unread in their browser, as `code`.
