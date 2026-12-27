# r0019 feat(search): what MDN offers to other sites

- **Status:** Done
- **Date:** 2026-12-26
- **Decisions:** [d0053](../decisions/d0053-mdn.md)

Can pages of MDN show beside the code? All of it is on https://developer.mozilla.org. We found no documentation that calls it a public API.

| Address | Gives | Size |
|:--|:--|--:|
| `/api/v1/search?q=…&locale=en-US` | Search results | 2 kB for two |
| `/en-US/search-index.json` | All titles | 190 kB, 1.5 MB unpacked |
| `/en-US/docs/<page>/index.json` | A page | 20 kB for `gap` |

- **None of them allows other sites** (CORS), so a browser needs a proxy in between.
- **Pages cannot be put in an iframe:** they send `X-Frame-Options: DENY`.
- **The text** is CC BY-SA, so it needs an attribution.
