# Known issues

What does not work in a dot although it works in an ordinary page, or on CodePen.

## `localStorage` throws an error

A script that uses `localStorage` stops at that line with a `SecurityError`. So do `sessionStorage`, `document.cookie` and `indexedDB.open()`.

**Why:** dots are untrusted code, so they run in a sandboxed iframe with an opaque origin, and browsers give such a page no storage. `allow-same-origin` would bring it back, but also let every dot read and change the app and the recent dots. Do not add it.

**Until then:** catch the error, and go on without what was stored:

```js
let saved = null
try {
  saved = localStorage.getItem('todos')
} catch {}
```

**Possible fix, not decided:** a stand-in for `localStorage` that only lives in memory. Such scripts would run, but what they store would be gone whenever the result reloads.

## Some links to a place in the dot open the app inside the result

`<a href="#there">` works, unless a script calls `stopPropagation()` on the click without `preventDefault()`. Then the app opens inside the result.

**Why:** relative addresses in a dot are those of the app. The dot catches such clicks on `window` (`packages/dot/src/bridge.ts`), and a stopped one does not get there.

## A stylesheet linked in the HTML wins over the CSS

On CodePen, the external stylesheets of a pen come before its CSS. Here a `<link rel="stylesheet">` in the HTML comes after it, so a library such as Bootstrap overrides the dot's own rules.

**Instead:** import it at the top of the CSS: `@import url("https://cdn.example/library.css");`. Pages opened as a file are changed that way by themselves.

## Maps of OpenStreetMap say “Access blocked”

Leaflet works, but `tile.openstreetmap.org` wants to know which page asks, and refuses dots.

**Why:** browsers send no `Referer` from a page with an opaque origin, see [r0046](research/r0046-libraries.md).

**Instead:** use OpenFreeMap, which needs no key. In the HTML, after Leaflet:

```html
<script src="https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js"></script>
```

In the CSS, `@import url("https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.2/dist/maplibre-gl.css");`, and in the JS, in place of `L.tileLayer(…)`:

```js
L.maplibreGL({ style: 'https://tiles.openfreemap.org/styles/liberty' }).addTo(map)
```
