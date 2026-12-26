# The account, on AT Protocol

Whoever logs in keeps all dots in an AT Protocol account of their own, the kind Bluesky uses. The dots are then on every device, a link to one has about 120 characters however long the code is, and we still run no server.
Without a login nothing changes: dots are in this browser, and in links that hold the code.

**Records are public.** So logging in makes all dots public, and the login says that before anything is sent. There are no private dots in an account; whoever needs one logs out.
**Their history is only public if one asks for it**, as it shows what was deleted. Each dot has a switch for that, see [sharing replays](STEPS.md#sharing-replays).

## How it works

- **`localStorage` stays what the app works with**, so it starts at once and works offline. `apps/dotsixteen/src/core/sync.ts` keeps it and the account the same.
- **When:** edits go into the account after a pause of 5 seconds, on leaving the page, and on Copy link. What other devices did comes in when a page opens, and on coming back to it. Servers count writes, and each version is sent to everyone who listens, so not every save goes there.
- **The bar only speaks up if syncing fails.** The menu shows it too. Being offline is no failure: only the menu says so. The dots stay here, and the next try makes up for it.
- **Copy link** gives `#at=<account>/<key>`, which always shows the latest version. If the account cannot be reached, it gives the long link.
- **Opening** such a link needs no login. `at.ts` asks [the directory of accounts](https://plc.directory) whose server has the account, and fetches the record there. The address stays until the first edit; from then on it is a copy of one's own, with `forkedFrom`. A link to one's own dot opens that dot.
- **The app may write dots, and nothing else**: the scope is `atproto repo:<the lexicon>`.
- **Logging out** takes the account's dots out of the browser, for shared computers. Edits that did not get through stay, and are not put into another account.
- **A login that ends by itself** keeps the dots. Edits wait for the next login.
- **Kept in the browser:** the login in `localStorage`, where dots cannot get at it because they run in a sandbox, and what `dots.ts` lists.
- **Who hears of it:** a handle that is typed in goes to Bluesky's public API, which knows the accounts of all servers. Whoever opens a link contacts the directory and the author's server.

## Two places, one dot

A dot has the same id in both, and that is the key of its record. **Not its name:** the names we make up are 1,296, so two browsers with 50 dots each share about two of them by chance.

| | |
|:--|:--|
| Only here | Put into the account |
| Only there | Shown here |
| Edited in one place | Goes to the other |
| Edited in both | The newer one wins, the other stays as a copy, "(older)" |
| Deleted in one place | Deleted in the other, unless it was edited there since |

Each write names the version it replaces, so nothing that is newer gets overwritten unseen. Newer goes by the clocks of the devices.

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
  "steps": "1…",
  "forkedFrom": { "uri": "at://…", "cid": "…" },
  "createdAt": "…",
  "updatedAt": "…"
}
```

`steps` is the history, [packed](STEPS.md), and may be missing, as in older records.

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
**Do not change `COLLECTION`** as long as there are dots under it. Records cannot be renamed, so the app would have to go on reading both names.

Not done yet: publishing the schema, so that other apps can look it up. The app does not need it. It takes

1. a DNS record, `_lexicon.dotsixteen.de TXT "did=<account>"`, naming the account that keeps the schema,
2. in that account, a record of the type `com.atproto.lexicon.schema` with the key `de.dotsixteen.dot`, holding `lexicons/dot.json`.

## Limits

- **Public:** everyone can read the dots, and others may keep copies of deleted ones. [Spaces](https://github.com/bluesky-social/proposals/blob/main/0016-permissioned-data/README.md), for data that is not public, are in beta and not encrypted.
- **Up to 1 MB** for a dot, which is what servers take. The [advice](https://atproto.com/guides/data-validation) is a few dozen kB. A larger one stays in the browser.
- **About 3 MB in the browser**, compressed. With more, the oldest dots are only in the account, and the menu does not show them.
- **Logins end** after at most [two weeks](https://atproto.com/blog/oauth-improvements), as there is no backend.
- **A link needs the author's server** to be up, and the record to still exist.
- **Embeds** (`/embed/`) only take links that hold the code.
- **Login works at `SITE`, which is https://dotsixteen.de, and on `127.0.0.1`** only, not at the project's address on `workers.dev`, in preview deployments or on `localhost`.

## Tests

`test/account.test.mjs` plays the servers. The whole way, from login to a copy by a second account and a second device, was also tried once against a real server, the PDS of `@atproto/dev-env`. It has not been tried with a Bluesky account yet.
