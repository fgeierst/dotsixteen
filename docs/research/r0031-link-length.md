# r0031 feat(share): how long a link may sensibly be

- **Status:** Done, with most chat and mail apps not checked at the source
- **Date:** 2026-12-28
- **Decisions:** [d0067](../decisions/d0067-long-links.md), [d0003](../decisions/d0003-link.md), [d0055](../decisions/d0055-loc.md)

There is no one limit. Who opens the link allows about a megabyte, who passes it on much less. The server does not matter: what follows the `#` is never sent to it.

## Recommendation

Built on the day it was written, see [d0067](../decisions/d0067-long-links.md).

| Link, characters | About lines of code | What it is good for |
|--:|--:|:--|
| 2,000 | 60 to 100 | Can go anywhere: a chat message, a QR code |
| 4,000 | 120 to 160 | Telegram, not Discord without Nitro |
| 8,000 | 250 to 300 | Mail, a document, the address bar |
| 1,000,000 | about 40,000 | The same browser, a bookmark, a file |

- **Keep `MAX_LINK` at 1,000,000.** It is just below what Firefox allows.
- **Keep the warning at 8,000** (`LONG_LINK`). “Some apps may cut it off” is true there, and for some already earlier. A warning at 2,000 would show for dots of 60 lines, which work in most places.
- **To help more**, say at Copy link from 2,000 characters on that chats may not take it, next to what it says about the QR code. A link to a dot in an account is always short.

## Browsers

| | Limit | Source |
|:--|--:|:--|
| Chromium | 2,097,152 | `kMaxURLChars` in [url_constants.h](https://github.com/chromium/chromium/blob/main/url/url_constants.h) |
| Chromium, address bar | shows 32 kB | [URL display guidelines](https://github.com/chromium/chromium/blob/main/docs/security/url_display_guidelines/url_display_guidelines.md) |
| Firefox | 1,048,576 | `network.standard-url.max-length` in [StaticPrefList.yaml](https://github.com/mozilla-firefox/firefox/blob/main/modules/libpref/init/StaticPrefList.yaml), read by a tool that summarizes, not seen word for word |
| WebKit | none found | [URL.h](https://github.com/WebKit/WebKit/blob/main/Source/WTF/wtf/URL.h) and [History.cpp](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/History.cpp), so not proven |

**Measured** in Chromium 159: a hash of 2,097,000 characters opens. One of 2,200,000 does not, although `history.replaceState` takes it without an error.

## Apps that pass links on

| | Characters | Source |
|:--|--:|:--|
| Discord, one message | 2,000, more with Nitro | [API docs](https://github.com/discord/discord-api-docs/blob/main/developers/resources/message.mdx), read as a summary |
| Telegram, one message | 4,096 | Search results only |
| Outlook on Windows, a link | 8,192, before a fix 2,084 | Search results only, from Microsoft's known issues |
| Signal | cuts very long links in folded messages, no number | [Android](https://github.com/signalapp/Signal-Android/issues/14821), [iOS](https://github.com/signalapp/Signal-iOS/issues/4394) |
| Slack | a message holds 40,000, a link maybe less | Search results only |

## Not checked

- WhatsApp, iMessage, Teams, Gmail: nothing that could be relied on. The sources for WhatsApp even disagree.
- Nothing was sent through any of these apps. A test with links of 2,000, 4,000, 8,000 and 16,000 characters on a phone would tell more than the above.
- The pages of Discord, Telegram, Slack and Microsoft could not be reached from the cloud session.
- Safari and Firefox were not run.
- The lines are at about 30 characters each, measured on our own code with the steps of `codec.ts`. A shared replay makes a link about 60% longer, see [r0018](r0018-steps.md).
