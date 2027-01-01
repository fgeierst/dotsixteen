# r0046 perf(preview): dots with GSAP, Vue and Tailwind

- **Status:** Done: built, open in Safari and Firefox
- **Date:** 2027-01-01

Do dots work that use GreenSock (GSAP 3.15), Vue 3.5 or Tailwind 4 in the browser? Eight dots: GSAP and Vue as a script tag and as an import, Vue with an import map, Vue with GSAP in its transitions, Tailwind without JS and with a theme of its own. Each was run, clicked, edited in all three languages, broken, and looked at in the list of dots.

All eight run, and so do their pictures. CSS edits keep the state of a Vue app, and a new Tailwind class shows at the next frame. Three things were not good.

In a template that is written in the HTML, components need their names with hyphens: `<transition-group>`. The browser makes `<TransitionGroup>` lower case, and Vue then takes it for an unknown element and says nothing, in the build for production. That is so on any page.

## Every edit downloaded the library again

Each run has a new opaque origin, and Chromium keeps no HTTP cache for those. Two ordinary iframes made one request for GSAP, two runs of a dot made two. The edit waited for it.

Now the spare iframe loads the scripts of the last run ahead of time, with `preload` and `modulepreload`. They stay when the dot is written into that page. The bridge names them, with all that modules import, so a chain of imports is not followed file by file.

From a key press in the JS to the result, median of 7, with a stand-in for a CDN (40 ms latency, 25 Mbit/s):

| | Before | After |
|:--|--:|--:|
| No library | 64 ms | 63 ms |
| GSAP, script tag | 213 ms | 63 ms |
| GSAP, import | 264 ms | 62 ms |
| Vue and GSAP | 265 ms | 77 ms |
| Tailwind | 236 ms | 67 ms |
| Vue | 226 ms | 159 ms |

The Vue dot had a variable called `open`. That word is in `EFFECTS` in `runner.ts`, for `window.open`, so this dot always waits for the full pause of 150 ms.

The number of downloads stays the same, one for each run. Only the waiting is gone. Less traffic would take a cache in the app, which would then fetch whatever address a dot names. Not tried.

## Braces showed while typing

An edit of `<button>{{ n }} clicks</button>` was patched into the page as it is written, so `{{ n }}` showed for about 230 ms until Vue had run again. HTML with `{{`, in a dot with scripts, now waits for that run.

## Errors in Vue were silent

Vue catches errors in `setup()` and in event handlers, and logs them. The result stayed empty, and no heading said why. An error given to `console.error` now counts as an error of the dot. In the browser's console such a line now seems to come from the bridge, but the stack of the error is still right.

## What it costs

199 bytes at the start, so its budget went from 24,600 to 24,800. Most of that is in the bridge, which runs in every dot. The rest loads later, and only for dots that load something (`packages/dot/src/libraries.ts`, 0.5 kB).

## Not checked

- Safari and Firefox. Should they drop what was preloaded, each run downloads it twice, and is as slow as before.
- The real CDNs, except for Leaflet and Lit: the cloud container could not reach them. The files were those of npm.
- Suggestions: the editor knows nothing of `gsap.`, `v-for` or Tailwind's classes.

## Eight more libraries

Tried the same way, more quickly, on the build with these changes: p5.js 2.4, Alpine 3.17, Lit 3.3, Three.js 0.188, D3 7.9, Chart.js 4.6, Leaflet 1.9 and Tone.js 15.1. Each ran from a link, reacted to a click or the mouse (Three.js: moved), ran again after edits, and had its picture. React was left out on purpose: its code is mostly JSX, which browsers do not run.

All eight work. What to know:

- **Leaflet: OpenStreetMap refuses its map tiles to dots**, with “403 Access blocked” in place of the map. Their [policy](https://operations.osmfoundation.org/policies/tiles/) asks for a `Referer`. In Chromium a dot sends none, because of its opaque origin: `referrerpolicy` in the dot does not change that, and it was so without the `Referrer-Policy` of our own site. [OpenFreeMap](https://openfreemap.org/quick_start/) works, without a key: seen on the preview with the real servers. It needs `maplibre-gl` and `@maplibre/maplibre-gl-leaflet` beside Leaflet.
- **Tone.js** only sounds after a click in the dot, as on any page.
- **p5.js** looks for its translations at an address of the app, and logs that it found none. Nothing else comes of it.
- **The console** of the browser warns that a preloaded script was not used, when nobody edits for a few seconds. It is the one for the next edit.
