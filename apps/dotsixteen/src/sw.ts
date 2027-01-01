// The service worker: keeps the app in the browser, so that it opens without a connection, and just as fast with a bad one.
// The page comes from the cache first. A downloaded update waits for a click or for all app tabs to close.
// Only the app. What dots load does not come through here, because they run in a sandbox, and /embed is for other sites.

/** All files of this version but the page. Filled in by the build, see vite.config.ts. */
declare const __FILES__: string[]
/** Also in the page, see vite.config.ts. */
declare const __VERSION__: string

type Waiting = Event & { waitUntil: (work: Promise<unknown>) => void }
type Fetching = Waiting & { request: Request; respondWith: (response: Promise<Response>) => void }
/** What we use of it. TypeScript's types for service workers do not go together with those for pages. */
const worker = self as unknown as {
  addEventListener(type: 'install' | 'activate', listener: (e: Waiting) => void): void
  addEventListener(type: 'fetch', listener: (e: Fetching) => void): void
  addEventListener(type: 'message', listener: (e: MessageEvent & Waiting) => void): void
  skipWaiting: () => Promise<void>
  clients: { claim: () => Promise<void>; matchAll: (options: { includeUncontrolled: boolean }) => Promise<unknown[]> }
  registration: { installing: unknown; waiting: unknown }
}

const PAGE = '/'
const FILES = __FILES__
const PREFIX = 'app'
/** Each version has a cache of its own, with its page and all its files. So a page never meets the files of another version. */
const CACHE = `${PREFIX}-${__VERSION__}`

async function install() {
  const cache = await caches.open(CACHE)
  // While a deployment spreads, the server may still have the page of another version. Then the browser tries again later.
  const page = await fetch(PAGE, { cache: 'no-cache' })
  if (!page.ok || !(await page.clone().text()).includes(__VERSION__)) throw new Error(`Could not download the app: ${page.status}`)
  await Promise.all(FILES.map(async (file) => {
    // Files have a hash in their name, so what another version has kept is the same.
    const kept = await caches.match(file, { ignoreVary: true })
    // `no-cache` asks the server: the browser may have kept a 404 from a deployment, and with one of those nothing is installed.
    await (kept ? cache.put(file, kept) : cache.add(new Request(file, { cache: 'no-cache' })))
  }))
  // Last, so that there is never a page without its files.
  await cache.put(PAGE, page)
}

/**
 * Versions before the last one go once no page is open that may still ask for their files. The last one stays: a page that
 * Safari has put to sleep does not count as open, but goes on later.
 */
async function tidy() {
  // The page that is opening now does not count yet: it gets this version.
  if ((await worker.clients.matchAll({ includeUncontrolled: true })).length) return
  const others = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE)
  // A newer version is being put there.
  if (worker.registration.installing || worker.registration.waiting) return
  await Promise.all(others.slice(0, -1).map((name) => caches.delete(name)))
}

/** From the cache. If that fails, whatever the reason, it is as if there were no service worker. */
async function answer(request: Request, path: string) {
  // The page only from this version. Files also from others, for pages that are still open.
  const find = async () => (await (await caches.open(CACHE)).match(path, { ignoreVary: true })) ?? (path === PAGE ? undefined : caches.match(path, { ignoreVary: true }))
  return (await find().catch(() => undefined)) ?? fetch(request)
}

worker.addEventListener('install', (e) => e.waitUntil(install()))
// Also for the page that is open: it has not loaded all of its files yet.
worker.addEventListener('activate', (e) => e.waitUntil(worker.clients.claim()))
worker.addEventListener('message', (e) => {
  if (e.origin === location.origin && e.data === 'update') e.waitUntil(worker.skipWaiting())
})
worker.addEventListener('fetch', (e) => {
  const { origin, pathname } = new URL(e.request.url)
  if (origin !== location.origin) return
  const opens = e.request.mode === 'navigate' && pathname === PAGE
  if (!opens && !pathname.startsWith('/assets/')) return
  e.respondWith(answer(e.request, pathname))
  if (opens) e.waitUntil(tidy())
})
