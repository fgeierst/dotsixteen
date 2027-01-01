# d0053 fix(offline): a cache for each version, and a way out of an old page

- **Status:** Accepted, not yet tried on a real iPhone
- **Date:** 2027-01-01
- **Changes:** how [d0034](d0034-offline.md) keeps the files. An update still waits for **Update** or for all tabs to close.

## Context

On an iPhone, `dotsixteen.de` said “Not opened: TypeError: Importing a module script failed.” after an update, for the second time. The page was an old one, and its files were gone from the cache and from the server.

All versions shared one cache. The page was put aside during the installation and moved to its place on activation, and then the files of other versions were deleted. Two ways lead to an old page without its files:

- **A deployment that is still spreading.** The browser gets the new `sw.js` and the new files, but still the old page. Reproduced in Chromium with v0.48.0: the error comes on every visit, and stays until the next release, because the service worker is already the newest.
- **An activation that is cut off** before the page is moved. Read from the code, not reproduced.

Which of them it was on the iPhone is not known. It could not be looked into there.

There was no way out either: **Update** is in the file that could not be loaded.

## Decision

- **Each version has a cache of its own**, `app-<version>`, with its page and all its files. Nothing is moved on activation. Files that another version has kept are copied, not downloaded again.
- **The version is in the page too**, as `<meta name="version">`. The service worker only installs a page of its own version. Otherwise the browser tries again later.
- **The version before stays**, also when no page is open: a page that Safari has put to sleep may not count as open. Older ones go.
- **If the dots cannot be opened** and the server has another version, the page saves the dot, deletes the cache of its own version and reloads, so the new page comes from the server. If the server has the same version, or there is no connection, it says “Not opened”, as before.

## Alternatives

- **Asking the server for the page first:** slower on every visit, see [d0034](d0034-offline.md).
- **Updating at once, without waiting:** does not help, a page and files of two versions could still meet.
- **Keeping old files on the server:** helps only as long as they are kept, and not without a connection.

## Consequences

- The start grows by 111 bytes, so its budget goes from 24,500 to 24,600. The way out has to be in the page itself: a file that loads later may be gone too.
- Two versions take about 400 kB in the browser instead of 200 kB.
- Who has the error now gets the new version after closing all tabs of the app once. The old page cannot repair itself.
- The first version with this leaves the old shared cache `app` alone. It goes with the update after that.
