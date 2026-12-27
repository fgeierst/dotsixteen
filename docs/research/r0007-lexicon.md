# r0007 feat(account): lexicons for snippets of code

- **Status:** Done
- **Date:** 2026-12-23
- **Decisions:** [d0044](../decisions/d0044-account.md)

Can dots be stored on AT Protocol in a format that other apps know, like a gist?

We looked for one to reuse:

| Lexicon | Shape | Fit |
|:--|:--|:--|
| [`org.tangled.snippet.string`](https://tangled.org/tangled.org/core/blob/master/lexicons/org/tangled/snippet/string.json), Tangled's gists | One file, as a blob of up to 1 MB | Poor: three files do not validate |
| `sh.tangled.string` | One file, as text | Tangled's older version, hardly written any more |
| [`li.plonk.paste`](https://tangled.org/oppi.li/plonkli/blob/main/src/lexicons/lexicons.ts) | One text of up to 64 kB | Poor |
| `in.atmob.paste.bundle` | Title and several files | Good shape, about 5 users |
| `dev.svelte.playground` | `name`, `files: [{ name, contents }]`, `forkedFrom`, dates | Closest, but it holds Svelte projects |

The last two shapes are read from public records, found with [UFOs](https://ufos-api.microcosm.blue), not from their schemas.
Dots stored as `dev.svelte.playground` would be broken entries in Svelte's app, and its schema can change without us.

So dots have a lexicon of their own, shaped like `dev.svelte.playground`. A lexicon cannot move to another domain: a new name is a new lexicon, and only the authors can move their records.
