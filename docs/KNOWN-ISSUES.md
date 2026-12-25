# Known issues

What does not work in a dot although it works in an ordinary page, or on CodePen. The last one is about the app itself.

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

**Why:** relative addresses in a dot are those of the app. The dot catches such clicks on `window` (`packages/dot/src/preview.ts`), and a stopped one does not get there.

## A stylesheet linked in the HTML wins over the CSS

On CodePen, the external stylesheets of a pen come before its CSS. Here a `<link rel="stylesheet">` in the HTML comes after it, so a library such as Bootstrap overrides the dot's own rules.

**Instead:** import it at the top of the CSS: `@import url("https://cdn.example/library.css");`. Pages opened as a file are changed that way by themselves.

## On an iPhone, there is empty space above the keyboard

In a tab of Safari 27.3, the page slides up when the on-screen keyboard opens. Below the bar, about 100 pixels stay empty, and the top of the page is out of view.

**Why:** a bug in Safari, [WebKit 332686](https://bugs.webkit.org/show_bug.cgi?id=332686). With `interactive-widget=resizes-content` the browser should make the page shorter and leave it in place, but Safari also scrolls it, by 98 pixels in that report.

**Decided:** we wait for Safari to fix it, and do not work around it with JavaScript.
