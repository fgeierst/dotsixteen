# Security

A dot is code from anyone: opening a link runs it. This is what keeps it away from the app, and what has to stay so.

## What there is to protect

- **The login** to an account on AT Protocol. It is in `localStorage`, and may write dots in that account, but nothing else.
- **The dots** in this browser, with their undo steps. Those also hold what was deleted.
- **The page itself.** Whoever runs code in it has both of the above, and speaks in the name of dotsixteen.de.

There is no server of our own, so there is nothing to break into there.

## Where the border is

| Where | What keeps a dot in |
|:--|:--|
| The result (`packages/dot/src/preview.ts`) | A sandboxed iframe with an opaque origin: no access to the page, its storage or its cookies. It may run scripts, send forms, and open dialogs and new tabs, which are sandboxed as well. It cannot lead the app to another page |
| Pictures of the dots (`apps/dotsixteen/src/core/picture.ts`) | The same with scripts only, and a policy without `fetch`, WebSockets and workers. Images and scripts still load from elsewhere |
| The result in a tab of its own (`mirror.ts`, `follow.ts` in `apps/dotsixteen/src/core`) | The same iframe. Its link holds no code, so nobody can send a full-page fake under our address |
| `<dot-sixteen>` and `/embed` | The same iframe, in the page of someone else |

A dot may do what any web page may: load from and send to anywhere. It does not know anything but itself.

## What has to stay so

1. **Never `allow-same-origin`** in the sandbox of a dot. Together with `allow-scripts` it takes the border away. Not `allow-top-navigation` or `allow-popups-to-escape-sandbox` either.
2. **What a dot says can be anything.** Look at `source` to see which frame a message is from, not at `origin`, which is always `null`. Turn its values into the type you expect. Do not decide anything about the login or the storage by them, and do not take the answer of `check()` for a proof.
   A dot also says which libraries it loaded, and the page for the next run loads them ahead of time. That may be the page of another dot, so only `http(s)` addresses get into it, as attributes that the browser writes (`packages/dot/src/libraries.ts`).
3. **Text of a dot never becomes HTML of the app.** That is its title, its code, its errors, and what comes from an account. Use `textContent` or `element()`. Only the editor writes HTML, for the colors, and escapes all text (`paint` in `packages/dot/src/editor/editor.ts`).
4. **Links, files and records are checked** when they are read: anyone can write them. See `packages/dot/src/codec.ts`, and `fromRecord` in `apps/dotsixteen/src/core/at.ts`, which also limits their size. Links have no such limit when they are unpacked.
5. **A dot should not freeze the app.** Loops in its JS are guarded (`packages/dot/src/loops.ts`), because the iframe can share our process. That is against accidents: scripts in the HTML have no guard, and whoever wants to can get around it.

`test/app.test.mjs` checks the first one: “a dot cannot reach the app”.

## Why there is no strict content security policy

An iframe with `srcdoc` inherits the policy of the page around it. Tried in Chromium: with `script-src 'self' 'unsafe-inline'` a dot could no longer load a library from a CDN, and with `require-trusted-types-for 'script'` the app did not start. So nothing catches a mistake in the third rule.

It would take a page of its own for the results, with its own policy. Not built.

`frame-ancestors 'none'` does work, because dots do not mind it. Not set: it would break the pages that show an ordinary link to a dot in a frame, instead of `/embed`.
