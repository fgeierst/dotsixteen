// The service worker: keeps the app in the browser, so that it opens without a connection, and just as fast with a bad one.
// The page comes from the cache first. A new version is fetched in the background, and shows the next time a page opens.
// Only the app. What dots load does not come through here, because they run in a sandbox, and /embed is for other sites.

/** All files of this version but the page. Filled in by the build, see vite.config.ts. */
declare const __FILES__: string[]
declare const __NEXT_PAGE__: string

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
const NEXT_PAGE = __NEXT_PAGE__
/** One for all versions: files have a hash in their name, so a new version only fetches what changed. */
const openCache = () => caches.open('app')
const pathOf = ({ url }: Request) => new URL(url).pathname

async function install() {
  const cache = await openCache()
  const kept = (await cache.keys()).map(pathOf)
  // `no-cache` asks the server: the browser may have kept a 404 from a deployment, and with one of those nothing is installed.
  await cache.addAll(FILES.filter((file) => !kept.includes(file)).map((file) => new Request(file, { cache: 'no-cache' })))
  // Keep the new page aside until activation; the active worker still serves the old page.
  const page = await fetch(PAGE, { cache: 'no-cache' })
  if (!page.ok) throw new Error(`Could not download the app: ${page.status}`)
  await cache.put(NEXT_PAGE, page)
}

async function activate() {
  const cache = await openCache()
  const page = await cache.match(NEXT_PAGE)
  if (page) {
    await cache.put(PAGE, page)
    await cache.delete(NEXT_PAGE)
  }
  await worker.clients.claim()
}

/** Files of older versions go once no page is open that may still ask for them. */
async function tidy() {
  // The page that is opening now does not count yet: it gets the newest version.
  if ((await worker.clients.matchAll({ includeUncontrolled: true })).length) return
  const cache = await openCache()
  const old = (await cache.keys()).filter((request) => ![PAGE, ...FILES].includes(pathOf(request)))
  // A newer version is being put there, with files that this one does not know.
  if (worker.registration.installing || worker.registration.waiting) return
  await Promise.all(old.map((request) => cache.delete(request)))
}

/** From the cache. If that fails, whatever the reason, it is as if there were no service worker. */
async function answer(request: Request, path: string) {
  const kept = await openCache().then((cache) => cache.match(path, { ignoreVary: true })).catch(() => undefined)
  return kept ?? fetch(request)
}

worker.addEventListener('install', (e) => e.waitUntil(install()))
// Also for the page that is open: it has not loaded all of its files yet.
worker.addEventListener('activate', (e) => e.waitUntil(activate()))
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
