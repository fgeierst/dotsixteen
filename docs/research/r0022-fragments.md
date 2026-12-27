# r0022 feat(preview): Web Fragments instead of the sandbox

- **Status:** Done: does not fit
- **Date:** 2026-12-26
- **Decisions:** [d0008](../decisions/d0008-sandbox.md)

Would [Web Fragments](https://github.com/web-fragments/web-fragments) 0.8.2 help? From its README and issues; its site could not be opened.

- **It would remove the isolation.** A fragment runs on the origin of the app. Its README says that it “prevents accidents, not attacks”. A sandbox is [only discussed](https://github.com/web-fragments/web-fragments/issues/257).
- **Dots would behave differently:** `vw`, media queries and `position: fixed` would mean the window of the app.
- **It weighs** about 13 kB and needs a gateway.

Two ideas came out of it, both open:

1. **Embeds that grow with their content.** The dot can report its height. Only if the page asks for it, only for the result alone, and with a maximum.
2. **Dots on a domain of their own.** `allow-same-origin` would be safe there, so `localStorage` would work, and a slow dot might no longer slow down typing. It needs a subdomain for each dot.
