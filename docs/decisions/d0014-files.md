# d0014 feat(files): open and save HTML files, copy as Markdown

- **Status:** Accepted
- **Date:** 2026-12-23
- **Commits:** a29f343

## Context

Dots need a way in and out that does not depend on us.

## Decision

Opening a file moves its inline styles and scripts to the CSS and JS, and makes a new dot. Saving writes one HTML file. Markdown has a block for each language.

## Alternatives

- A styled `<select>` for the actions: tried, but it is announced as a choice, and arrow keys could set off an action.

## Consequences

- Moved scripts run at the end of the page.
- Files that the page refers to by a relative path are not loaded.
