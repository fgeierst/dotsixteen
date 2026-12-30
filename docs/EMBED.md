# Put a dot on another page

`npm run build` also makes `dist/embed`: the `<dot-sixteen>` element, and a page for an `<iframe>`.

```html
<script type="module" src="https://YOUR-HOST/embed/dot-sixteen.js"></script>
<dot-sixteen label="Card">
  <pre data-lang="html">&lt;button>Press&lt;/button></pre>
  <pre data-lang="css">button { color: teal }</pre>
</dot-sixteen>
```

| | |
|:--|:--|
| `src` | A link to a dot, in place of the `<pre>` elements |
| `view` | `split` (as without it), `code` or `result` |
| `label` | What screen readers call it. Give each dot on a page its own |
| `el.dot` | Its title and code. Set it to start with something else |
| `change` | The event after each edit |
| `await el.check('return document.title')` | Runs the body of an async function inside the dot, once that shows the last edit. For feedback, not for grades: a dot can fake the answer |

A dot runs when it comes near view, or when `check()` asks it something; until then it has a Run button. So a page can have many. Printed, those that have not run yet show only their code.

The page sets its height and its colors: `dot-sixteen { --bg: …; --text: … }`, see `packages/dot/src/tokens.css`. Without JavaScript the page shows the `<pre>` elements. The host has to send `Access-Control-Allow-Origin` for `/embed`, as `apps/dotsixteen/public/_headers` does.

**With a content security policy** the element needs `script-src 'unsafe-inline' https://YOUR-HOST; worker-src blob: https://YOUR-HOST`, because a dot inherits the policy of the page. Without `worker-src` only the types in the JS suggestions are missing. Where that is not possible, as in many an LMS, use the page. It only needs to be allowed in a frame:

```html
<iframe title="Card" src="https://YOUR-HOST/embed/?view=split#dot=1…" width="100%" height="500"></iframe>
```

It takes the part after `#` of any dot link.

## Testing in other browsers

```sh
BROWSER=webkit node --test test/embed.test.mjs   # <dot-sixteen> in Safari’s engine, or firefox. First: npx playwright install webkit
```
