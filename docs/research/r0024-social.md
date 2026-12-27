# r0024 feat(share): images for social cards

- **Status:** Prototype in `bench/cards`, nothing in the app
- **Date:** 2026-12-27
- **Decisions:** [d0058](../decisions/d0058-cards.md)

What is said here about AT Protocol and about other sites has not been tried.

A link to a dot that someone posts should show what the dot looks like. **The plan:** the browser of the author makes the image, their account keeps it, and a small Worker hands it to the sites that ask.

## Why there is no card today

- **Every dot is the same page.** `#dot=…` and `#at=…` come after the `#`, which browsers do not send to a server. A site that looks at the link only gets `index.html`.
- **There is no server**, only static files. Those sites do not run scripts, so the title and the image have to be in the HTML that they get.

So only dots in an account can have a card. For the others, the whole dot would have to go to the server.

## The plan

```text
Browser of the author ──► Account of the author ──► Small Worker ──► Slack, WhatsApp, LinkedIn, …
runs, freezes and         keeps the image, and      looks up the      read the page of the link
draws the dot             the record of the dot     record, returns
       │                                            title and image
       └──► Post on Bluesky, from the app: brings its own title, link and image, no server needed
```

1. On Copy link, if the dot is in an account and has changed since its last image, the app runs it out of sight, as `picture.ts` does for the list: 1.5 seconds on a clock of our own, then it stands still and tells which part matters.
2. The page of the dot copies itself into an SVG and draws that on a canvas, see [`snapshot.mjs`](../../bench/cards/snapshot.mjs). The app gets an image of 1200 × 630 pixels.
3. The app uploads it with `com.atproto.repo.uploadBlob`, and refers to it in the record of the dot. Servers clean up images that no record refers to.
4. The link that is copied has an address that a server can see, such as `/at/<account>/<key>`. The Worker looks up the record there, and returns a page with `og:title` and `og:image`, which leads people on to `#at=…`.

If the dot has nothing to show, or the snapshot misses something, there is no image, and the card shows the title and some code.

### What has to change

| What | Now | Then |
|:--|:--|:--|
| Lexicon | Title, files, steps | Also `image`, a blob, optional |
| Permission | `repo:de.dotsixteen.dot`: writes dots, and nothing else | Also uploads images. Everyone signed in has to log in again |
| Hosting | Static files | Also a Worker, for `/at/` only |
| Links to published dots | `#at=<account>/<key>` | `/at/<account>/<key>`. The old ones must go on working |

A post on Bluesky from the app would need a permission of its own, to write posts.

**Not when the dot is synced:** that happens while someone edits, and would upload an image each time.

## What the prototype showed

It makes a card of each of 30 test dots in two ways, with the same moment and the same part: a screenshot by a headless browser, and the snapshot in the page.

```sh
FONT=<any .woff2> node bench/cards/run.mjs <folder for the images>
```

![Six dots as cards, each as a screenshot and as a snapshot. The button, WebGL and the clock look the same. In the snapshot the photo is missing, the web font is replaced, and the glass effect has a darker shadow](social/social-cards.png)

| | Screenshot by a server | Snapshot by the author |
|:--|:--|:--|
| Time for each | About 75 to 300 ms | About 45 to 160 ms |
| Size | 4 to 244 kB, as PNG | 3 to 20 kB, as WebP. Most of the difference is the format |
| True to the dot | It is what the other is compared with | 25 of 28 differ in under 2% of the pixels. The other two dots have nothing to show |
| Images of other sites | Shown | Missing, unless that site allows copying them |
| Web fonts | Shown | Replaced. Could be put into the SVG, where the site allows it |
| Dots that are published already | Have a card at once | Have none until their author copies the link again |
| Runs where | A browser on the server, which costs time and needs limits | The author's browser, and a Worker that only looks things up |

Measured in Chromium on one machine, not on Cloudflare.

**Decided:** the snapshot. The image belongs to the author, like the dot, and the server stays tiny. Screenshots could later fill in for dots with photos and web fonts.

## Open questions

- **Safari and Firefox:** does the snapshot work there? Safari has had trouble with HTML in an SVG on a canvas.
- **Format:** WebP is smaller, but not every site may take it for a card. JPEG is the safe choice.
- **Trust:** the image comes from the author, so a changed app could upload one that does not show the dot. The same is true of any page with a card.
- **How does the snapshot know that something is missing?** Images it can count: copying them throws an error. Fonts it would have to look for in the CSS.
- **Whose server sends the image:** the author's, or the Worker with a cache in front?
- **Deleted dots:** other sites keep their cards for a while.

## Order of work

1. The snapshot in the app, behind a command such as “Save as image”. Useful by itself, needs no server and no new permission, and shows how it does in other browsers.
2. The image in the account: lexicon, permission, upload on Copy link.
3. The Worker, and links with `/at/`.
