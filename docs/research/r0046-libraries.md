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

199 bytes at the start. With what [d0054](../decisions/d0054-motion.md) added, its budget is now 25,000. Most of that is in the bridge, which runs in every dot. The rest loads later, and only for dots that load something (`packages/dot/src/libraries.ts`, 0.5 kB).

## Not checked

- Safari and Firefox. Should they drop what was preloaded, each run downloads it twice, and is as slow as before.
- Edits and times with the real CDNs: the cloud container could not reach them, so those used the files of npm. The examples below were opened with the real ones, in the browser of the Claude app.
- Suggestions: the editor knows nothing of `gsap.`, `v-for` or Tailwind's classes.

## Eight more libraries

Tried the same way, more quickly, on the build with these changes: p5.js 2.4, Alpine 3.17, Lit 3.3, Three.js 0.188, D3 7.9, Chart.js 4.6, Leaflet 1.9 and Tone.js 15.1. Each ran from a link, reacted to a click or the mouse (Three.js: moved), ran again after edits, and had its picture. React was left out on purpose: its code is mostly JSX, which browsers do not run.

All eight work. What to know:

- **Leaflet: OpenStreetMap refuses its map tiles to dots**, with “403 Access blocked” in place of the map. Their [policy](https://operations.osmfoundation.org/policies/tiles/) asks for a `Referer`. In Chromium a dot sends none, because of its opaque origin: `referrerpolicy` in the dot does not change that, and it was so without the `Referrer-Policy` of our own site. [OpenFreeMap](https://openfreemap.org/quick_start/) works, without a key: seen on the preview with the real servers. It needs `maplibre-gl` and `@maplibre/maplibre-gl-leaflet` beside Leaflet.
- **Tone.js** only sounds after a click in the dot, as on any page.
- **p5.js** looks for its translations at an address of the app, and logs that it found none. Nothing else comes of it.
- **The console** of the browser warns that a preloaded script was not used, when nobody edits for a few seconds. It is the one for the next edit.

## Examples

One dot for each library, as short as it gets. Opening one runs it.

- [GSAP](https://dotsixteen.de/#dot=1JcvBCgIhEADQXxnmsgWma93EpE51DDpmh8WVNEpFp2iJ_j2i-3sn3B23B2Som6uxELTq1hYDUWlKCDcmfm2jv8Vn5cmTSOUuLm0om5VFo8U_GZt0kGYftQjSIENk-EOc8qwLsmPwhpeCZd8zqL74gRQsJIMpT1kB1YeHzxzPXw)
- [Vue](https://dotsixteen.de/#dot=1PcxBasMwEEDRqwzThW3iSIXujC3SS2QTZaFYKlUaSYM0dhZCdw-l0N2HB_-C583hiLP1O3i7aDREGtV825hThNP68OvPojEeDhpVrRChtVn-sZql9bvCEXFEHyhlhgprdobdJxE0-MopQPfNTGWScrVR3It1D79nER3LSEHumzt9SOsL_6ZwJRxvOT2Ly4JysuJeOh3_n30Fa9hM0A-wKOgrxAneoQ3QBhHSFrnv3gxRN-D1BQ)
- [Tailwind](https://dotsixteen.de/#dot=1LYxBCsIwEAC_EvbcdFsoIpKGHn2AN-OhTYOJpjFkF1t_L1JhDnOZucJlDHENaYYKFNkSMgsqtjfgmTOdEO2c6gfNLoZ3qZNjTHnBgf-ZJcKpvFZyZegMaIX7RJukfCtsHIl6A1keBbuNZbfFXVYf2InpLun5kYemMaDPQaFvNVTw4_YF)
- [p5.js](https://dotsixteen.de/#dot=1JcxBCsIwEEDRqwyzaiFkpJCN1OIxFONCk4hTkmlIUl2Idxd19TePf8Js9FxR4Vhd4dygFrezeG8t1y2R86Ln6kPkR9ESGklOlM1-oMhXykYn_gKL00j_wYQKUeFtFdd4EfDl8ux6eFkBcFxcDF1a1hoOCn49Khg2vZU3nj8)
- [Alpine](https://dotsixteen.de/#dot=1JYzLCsIwEEV_ZZhtHxHclSbU73Bc1CRiajsNySgB8d-lLdzNhXPOFS9zDOyxxj7bFKKA8w-fICerCZ8iMXdKWcftlJ2fwye17EVxXNS4m1MezsqFLDu0hA0kNL06coa4v79FVobSuFFGTfgF7uAEP0IY7BzsSxNyVRFCacQX2e6eOESDNW67_QE)
- [Lit](https://dotsixteen.de/#dot=1TY5BCsIwEAC_suTSFmND8SaheBE89AdWqDRbEkm2JdmKUvp3oXrwNLeZuYrGsZBCh_feulqrL4UUQgoXpjEyLNA4PnsMSCzBcvCwwhDHAJllntJRqd5Q-UgGvXvGkpAVTUF5x6eD2mEKWUv9nHgMP0sqDQ6OMM-2XCah9_eUAF-MZNJfD5aWACKSwZgXsEBEniNtF522VX1xWtmq7mBtaS3E7QM)
- [Three.js](https://dotsixteen.de/#dot=1RZBNSwMxEIb_yrCXJlJmFS-tsuIH0ksrogUProfsZqQpm0yYpLVV_O8SixXmMDzv8Mwwr9VyJUS4TtW4OpTzkSXDCZgES3gX9jBa5RzTRV33NuA6WRrcVjBQrkP0dS6G61M8m0zqbuMGeyDo2W6Goh61oeeQMgg0EOgDlvhC3Wz-RMGSkCg9hnSMnnsKVFB_RI8kKVKf3ZbujCcxSv8pO94dxxaUVurQ3vJuRuwpy76o_vMHFm-GhckkzgxK6zZY7jeeQsaO7R5NjBSsErTs7wcqgW5DQmOt6nhXFmPk5LLjgJ_QwHkbBBPlm-C8KXTOHJXKGpor-CoHonD-TXAPDWSoYTqdXoKg_D5ApTH0Gr519fYD)
- [D3](https://dotsixteen.de/#dot=1PYvBCsIwEAV_ZdlLEglJIaIobVHwL2wPJQltSo0lWaqfL2r1OG_eXPFiUGKZbQozQU62anAgmvNRa-uiGrPzU1iSip50nG_amdO-wbrU36RuYpmX_s1LX6NElOiMyn7yljjLS8_ESudp4ix5S0wo11HHr6aQcCgk7IpWqPEe4s83EUB1RImzJ5PAnYQgoKohwAa2hVjdIzgamATzXwYf-oE-yefvBLYv)
- [Chart.js](https://dotsixteen.de/#dot=1LY3dCoJAEIVfZZibLRhciq7EJOgRunS9WNeBChttdzJEfPeovDs_3-FUeL76qNk9IWGRQrwNCimGo8Or6pBya0Mr2T213N3GmAmrleFhw7o6HRyWhf0PSydF8DL6VBZ2FUiIhMJv-B1t2j68HiyaPV8cpwt3HLSPG_PHzZZgdgKg08A5mMZHQ1_fevU5zND5hruUQ2W8ITCNqenXJdZvOq9gtSPY17DUsJCTZYv1Bw)
- [Leaflet](https://dotsixteen.de/#dot=1nZAxT8MwEIX_iuUliZTaDQIEoa2ysXRELHUHN762rmzH8h1BFeK_I5JWqligjHd677t3b8WXoLcOiJd8hm2ykRimdq74nihiLWVrgjigAWf7JAKQDNFLN5qaSvHFTI6-hQpXELyOzm4STHauuZPGIl2uxAH_TW7OnEvg5Jx4Kn5mNrZn1swV9zoqzpCODr5vgN3tqWaP034_OIztF7zkjfWxS8Teksv_2tL432kULaLixZMKV6B-qeuE5CVvu4DEvI5szpbC65hnXsesEAj0auE9X90-iKpkVSXu1yWrbgoVBt3Ael7mH2MDNcvOgcg6QNFFCNsE4HUUXdrJQYXS2Q0kOmbssxDamJcu9zoWfP0F)
- [Tone.js](https://dotsixteen.de/#dot=1LY3LCsIwEAB_JewlLZQEQUGkLYp-gKg366GmS41NNzXZKv178XEcGGbOcPKE6h4hgzyaYAcWMZiighvzEFdam4bUPTbo7DMoQtY09Jo94Xq20NfRukb_ExWUuf41yory68jsqdy7esr1HyADyKDxZuyRWD1GDNMRHRr2IZE_SabKk3HWdKIQSSqKUhC-xHdynIhvSarY7zCypZqtpw8H27YYNsy16Q7osI6YyO1cZkIuSaZweQM)
