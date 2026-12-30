# r0006 feat(preview): connect two tabs

- **Status:** Done
- **Date:** 2026-12-23
- **Decisions:** [d0013](../decisions/d0013-tab.md)

How can a second tab show the result live, and is that safe? Tried with a prototype, in Chromium only.

- **`BroadcastChannel`:** a CSS edit is painted after about 2 ms and a JS edit after about 54. It survives a reload on either side.
- **Without `noopener`** the two tabs share a process: a dot that was busy for 800 ms stalled the editor for 803. With it, for 5 ms. `window.open` with `postMessage` needs the opener, so it cannot have `noopener`.
- **`storage` events** only come when something is saved. A shared or service worker brought no gain. WebRTC and WebSocket need a server.
- **It does not reach a page with `CSP: sandbox`**, so the result has to stay in an iframe.
- **Hidden tabs** are [slowed down by Chrome](https://developer.chrome.com/blog/background_tab).
- **CodePen** [limits its Debug View](https://blog.codepen.io/documentation/debug-view/) for free accounts, after it was abused for spam.

Not checked: Firefox and Safari.
