# Published dots, on AT Protocol

A dot can be published into its author's own AT Protocol account, the kind Bluesky uses. It gets a link of about 100 characters, however long the code is, and we still run no server.
Links that hold the code stay the normal way to share: they work without an account or anyone's server, for dots that are not public, and for large ones.

## How it works

- **Opening** `#at=<account>/<key>` needs no login. `apps/dotsixteen/src/core/at.ts` asks [the directory of accounts](https://plc.directory) whose server has the account, and fetches the record there. The address stays until the first edit; from then on it is a copy of one's own, in a link as always.
- **Publishing** is a command, never autosave: every record is public. `apps/dotsixteen/src/core/publish.ts` leads to the login on the server of the account, and back to the same dot. Only a second click publishes.
- **The app may write dots, and nothing else**: the scope is `atproto repo:<the lexicon>`.
- **Updating** keeps the link. If the record was changed from elsewhere since, it is left alone.
- **A dot made from a published one** gets a record of its own, with `forkedFrom`.
- **Kept in the browser:** the login in `localStorage`, where dots cannot get at it because they run in a sandbox, and `at:<id>` with the record that belongs to a dot. Signing out deletes the login.
- **Who hears of it:** a handle that is typed in goes to Bluesky's public API, which knows the accounts of all servers. Whoever opens a published dot contacts the directory and the author's server.

## The lexicon

`lexicons/dot.json`, shaped like `dev.svelte.playground`:

```json
{
  "$type": "de.dotsixteen.dot",
  "title": "Brave otter",
  "files": [
    { "name": "index.html", "contents": "…" },
    { "name": "style.css", "contents": "…" },
    { "name": "script.js", "contents": "…" },
    { "name": "README.md", "contents": "…" }
  ],
  "forkedFrom": { "uri": "at://…", "cid": "…" },
  "createdAt": "…",
  "updatedAt": "…"
}
```

We looked for one to reuse, in December 2026:

| Lexicon | Shape | Fit |
|:--|:--|:--|
| [`org.tangled.snippet.string`](https://tangled.org/tangled.org/core/blob/master/lexicons/org/tangled/snippet/string.json), Tangled's gists | One file, as a blob of up to 1 MB | Poor: three files do not validate |
| `sh.tangled.string` | One file, as text | Tangled's older version, hardly written any more |
| [`li.plonk.paste`](https://tangled.org/oppi.li/plonkli/blob/main/src/lexicons/lexicons.ts) | One text of up to 64 kB | Poor |
| `in.atmob.paste.bundle` | Title and several files | Good shape, about 5 users |
| `dev.svelte.playground` | `name`, `files: [{ name, contents }]`, `forkedFrom`, dates | Closest, but it holds Svelte projects |

The last two shapes are read from public records, found with [UFOs](https://ufos-api.microcosm.blue), not from their schemas.
Dots stored as `dev.svelte.playground` would be broken entries in Svelte's app, and its schema can change without us.

## The name

The lexicon is `de.dotsixteen.dot`, after the domain dotsixteen.de. It does not depend on where the app is: a new address changes only `SITE` in `apps/dotsixteen/src/core/site.ts`, and people have to sign in again.
**Do not change `COLLECTION`** once dots are published. Records cannot be renamed, so the app would have to go on reading both names.

Not done yet: publishing the schema, so that other apps can look it up. The app does not need it. It takes

1. a DNS record, `_lexicon.dotsixteen.de TXT "did=<account>"`, naming the account that keeps the schema,
2. in that account, a record of the type `com.atproto.lexicon.schema` with the key `de.dotsixteen.dot`, holding `lexicons/dot.json`.

## Limits

- **Public:** everyone can read published dots, and others may keep copies of ones taken down. [Spaces](https://github.com/bluesky-social/proposals/blob/main/0016-permissioned-data/README.md), for data that is not public, are in beta and not encrypted.
- **Up to 1 MB**, which is what servers take. The [advice](https://atproto.com/guides/data-validation) is a few dozen kB.
- **Logins end** after at most [two weeks](https://atproto.com/blog/oauth-improvements), as there is no backend.
- **A link needs the author's server** to be up, and the record to still exist.
- **Embeds** (`/embed/`) only take links that hold the code.
- **Login works at `SITE`, which is https://dotsixteen.de, and on `127.0.0.1`** only, not at the project's address on `workers.dev`, in preview deployments or on `localhost`.

## Tests

`test/publish.test.mjs` plays the servers. The whole way, from login to a copy by a second account, was also tried once against a real server, the PDS of `@atproto/dev-env`. It has not been tried with a Bluesky account yet: that needs the deployed app.
