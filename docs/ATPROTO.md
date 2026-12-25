# Proposal: dots on AT Protocol

**Status: out of scope for now.** Nothing here is built. This records what we found in December 2026, so that we need not start over.

Dots could be stored in their author's own AT Protocol account, the kind Bluesky uses. Links would become short, and we would still run no server.
Today's links stay: they work without anyone's server, for private dots and for large ones.

## Which lexicon

A lexicon is the schema of a record. We looked for one to reuse, like GitHub gists:

| Lexicon | Shape | Fit |
|:--|:--|:--|
| [`org.tangled.snippet.string`](https://tangled.org/tangled.org/core/blob/master/lexicons/org/tangled/snippet/string.json), Tangled's gists | One file, as a blob of up to 1 MB | Poor: three files do not validate |
| `sh.tangled.string` | One file, as text | Tangled's older version, hardly written any more |
| [`li.plonk.paste`](https://tangled.org/oppi.li/plonkli/blob/main/src/lexicons/lexicons.ts) | One text of up to 64 kB | Poor |
| `in.atmob.paste.bundle` | Title and several files | Good shape, about 5 users |
| `dev.svelte.playground` | `name`, `files: [{ name, contents }]`, `forkedFrom`, dates | Closest, but it holds Svelte projects |

The last two shapes are read from public records, found with [UFOs](https://ufos-api.microcosm.blue), not from their schemas.

**Proposal: a lexicon of our own, shaped like Svelte's.** Dots stored as `dev.svelte.playground` would be broken entries in Svelte's app, and its schema can change without us.

```json
{
  "$type": "<our.domain>.dot",
  "title": "Brave otter",
  "files": [
    { "name": "index.html", "contents": "…" },
    { "name": "style.css", "contents": "…" },
    { "name": "script.js", "contents": "…" }
  ],
  "forkedFrom": { "uri": "at://…", "cid": "…" },
  "createdAt": "…",
  "updatedAt": "…"
}
```

A Tangled snippet could be an export, as the one HTML file that `toHtml` makes. It cannot be the storage: `fromHtml` does not always restore the same three panes. JS that uses `document.write`, for example, comes back in the HTML.

## How it would work

- **Opening** needs no login. The link is `#at=<did>/<key>`, about 50 characters. The app looks up the author's server in the account directory and fetches the record.
- **Publishing** uses OAuth in the browser, with one static metadata file. The scope `repo:<our.domain>.dot` covers dots only: in `@atproto/oauth-scopes` it allows them and refuses Bluesky posts.
- **It is a command, not autosave.** Autosave runs 300 ms after an edit, and every write is public.
- **Size:** `@atcute/oauth-browser-client` with `@atcute/client` is 7.5 kB gzipped, and `@atcute/identity-resolver` up to 8.3 kB more. `@atproto/oauth-client-browser` is 57 kB. Loaded when first used, so the startup hardly grows.
- **In the code:** loading goes in `apps/dotsixteen/src/core/store.ts`, publishing in a chunk of its own.

## Limits

- **Public:** everyone can read published dots, and others may keep copies of deleted ones. [Spaces](https://github.com/bluesky-social/proposals/blob/main/0016-permissioned-data/README.md), for data that is not public, are in beta and not encrypted.
- **A domain of our own is required.** It names the lexicon and identifies the app at login. Publishing the schema needs a DNS record, which we cannot set under `workers.dev`.
- **Records should stay small:** a few dozen kB, with a [suggested maximum](https://atproto.com/guides/data-validation) of 1 MiB. Larger dots stay in links.
- **Logins end** after at most [two weeks](https://atproto.com/blog/oauth-improvements) without a backend.
- **A link needs the author's server** to be up, and the record to still exist.

## If we pick this up

1. Choose the domain. The name is hard to change once dots exist.
2. Check that a browser can read records from users' own servers. The account directory and Bluesky's API allow requests from other sites; the servers themselves are untested, and so are login and writing.
3. Open `#at=` links, read-only. This tests the record format without a login.
4. Add publishing.
