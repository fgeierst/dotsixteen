# dotsixteen

A research prototype: what could a browser-first code editor look like, built with modern web techniques?
Built for learners, it is a tiny HTML/CSS/JS playground with a live preview, direct-manipulation knobs, step-by-step replay, image attachments, and link-based sharing—with optional AT Protocol storage.

<a href="https://dotsixteen.de/#at=did:plc:y3zkcheff6qz7jnyftttet2f/d5a94af8-a60b-4f25-ac24-82e00260b9b8"><img src="docs/screenshot.jpg" alt="dotsixteen showing CSS, a README, and an attached NotoV1Panda.svg next to its live preview" width="720"></a>

All documentation lives in [docs/](docs/README.md): [how it works & limits](docs/GUIDE.md), [architecture & benchmarks](docs/ARCHITECTURE.md), [accessibility](docs/ACCESSIBILITY.md), [embedding](docs/EMBED.md), [security](docs/SECURITY.md), and the [decisions and research](docs/README.md) behind it.

## Quick start guide

```sh
npm install
npm run dev      # start the dev server (add `-- --host 127.0.0.1` to try AT Protocol login)
npm run build    # build static site and embed bundle into dist/
npm run check    # type-check
npm test         # build and run tests in Chromium
npm run fuzz     # run fuzz tests
npm run perf     # build and check performance budgets
npm run inp      # measure interaction latency
```

## Using the web component

`npm run build` outputs the `<dot-sixteen>` custom element to `dist/embed/dot-sixteen.js`. Include it on any page with `<pre>` blocks for the initial code (or pass a `src` link to a dot):

```html
<script type="module" src="https://YOUR-HOST/embed/dot-sixteen.js"></script>
<dot-sixteen label="Card">
  <pre data-lang="html">&lt;button>Press&lt;/button></pre>
  <pre data-lang="css">button { color: teal }</pre>
</dot-sixteen>
```

Use `view="split|code|result"` to pick the layout, listen to the `change` event for edits, style it via CSS custom properties (`--bg`, `--text`), or fall back to the `/embed/` iframe page where CSP restricts inline scripts. See [docs/EMBED.md](docs/EMBED.md) for the full API, CSP rules, and iframe usage.

## License

[MIT](LICENSE). Third-party licenses included in the build are listed in `dist/licenses.txt`.
