// The only code that runs on the server: /mdn passes on pages, search and browser support from MDN, which lets no
// other site read them. It keeps nothing about who asks, and all else on the site is a file.
import type { Compat, Found, Page, Part } from './core/mdn'

const MDN = 'https://developer.mozilla.org'
const SUPPORT = 'https://bcd.developer.mozilla.org/bcd/api/v0/current'
const HOUR = 3600
const MAX_QUERY = 100
const RESULTS = 8

type Statement = { version_added?: string | boolean | null; version_removed?: string | boolean | null; partial_implementation?: boolean; flags?: unknown[] }
type Feature = { __compat?: { description?: string; support: Record<string, Statement | Statement[]>; status?: { deprecated?: boolean; experimental?: boolean } } } & { [name: string]: Feature }
type Section = { type: string; value: { id: string | null; title: string | null; isH3: boolean; content?: string; query?: string; specifications?: { bcdSpecificationURL: string; title: string }[] } }

const BROWSERS = ['chrome', 'edge', 'firefox', 'safari', 'chrome_android', 'safari_ios']

/** As few words as fit into a table. */
function version(statements?: Statement | Statement[]) {
  const [first] = [statements ?? {}].flat()
  if (first.version_added === null || first.version_added === undefined) return '?'
  if (!first.version_added || first.version_removed) return 'No'
  if (first.flags?.length) return 'Flag'
  return `${first.version_added === true ? 'Yes' : first.version_added}${first.partial_implementation ? '*' : ''}`
}

/** The feature, and those below it, in one list. */
function features(feature: Feature, name: string): Compat['features'] {
  const { __compat: own, ...below } = feature
  return [
    ...(own ? [{ name: own.description ?? name, note: own.status?.deprecated ? 'Deprecated' : own.status?.experimental ? 'Experimental' : '', versions: BROWSERS.map((b) => version(own.support[b])) }] : []),
    ...Object.entries(below).flatMap(([key, value]) => features(value, key)),
  ]
}

const partOf = ({ type, value }: Section): Part => ({
  id: value.id ?? '',
  title: value.title ?? '',
  sub: value.isH3,
  ...(type === 'browser_compatibility' ? { support: value.query } : type === 'specifications' ? { specs: value.specifications?.map((s) => ({ url: s.bcdSpecificationURL, title: s.title })) } : { html: value.content ?? '' }),
})

const KINDS: [RegExp, string][] = [[/^web-api/, 'Web API'], [/^css/, 'CSS'], [/^html/, 'HTML'], [/^svg/, 'SVG'], [/^javascript/, 'JS']]
/** `css-shorthand-property` as people write it. */
const kindOf = (type = '') => KINDS.reduce((s, [from, to]) => s.replace(from, to), type).replaceAll('-', ' ')

const read = async (url: string) => {
  // `cf` keeps the answer near the reader, so that MDN is asked once a day. Only Cloudflare knows it.
  const response = await fetch(url, { headers: { accept: 'application/json' }, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 24 * HOUR, 404: HOUR } } } as RequestInit)
  if (!response.ok) throw response.status
  return response.json()
}

async function page(slug: string): Promise<Page> {
  const { doc } = await read(`${MDN}/en-US/docs/${slug}/index.json`)
  return {
    slug: doc.mdn_url.replace('/en-US/docs/', ''),
    title: doc.short_title ?? doc.title,
    kind: kindOf(doc.pageType),
    since: doc.baseline?.baseline_low_date?.replace(/[^\d-]/g, '') ?? '',
    limited: doc.baseline?.baseline === false,
    parts: doc.body.map(partOf),
  }
}

async function search(query: string): Promise<Found[]> {
  const { documents } = await read(`${MDN}/api/v1/search?${new URLSearchParams({ q: query.slice(0, MAX_QUERY), locale: 'en-US' })}`)
  return documents.slice(0, RESULTS).map((d: { mdn_url: string; title: string }) => ({ slug: d.mdn_url.replace('/en-US/docs/', ''), title: d.title }))
}

async function support(query: string): Promise<Compat> {
  const { data } = await read(`${SUPPORT}/${encodeURIComponent(query)}.json`)
  return { features: features(data, query.split('.').at(-1)!) }
}

/** Only what goes into the path as it is meant: no `..`, and nothing that starts a query. */
const safe = (path: string) => {
  const parts = decodeURIComponent(path).split('/')
  if (parts.some((p) => !p || /^\.+$/.test(p) || /[\\?#%\s]/.test(p))) throw 404
  // Not encodeURIComponent: MDN does not know `%3Ahover`.
  return encodeURI(parts.join('/'))
}

export async function answer(request: Request): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url)
  const [, what, rest] = /^\/mdn\/(\w+)\/?(.*)$/.exec(pathname) ?? []
  const query = searchParams.get('q')?.trim()
  if (request.method !== 'GET') return new Response(null, { status: 405 })
  try {
    const found = what === 'docs' && rest ? page(safe(rest)) : what === 'search' && query ? search(query) : what === 'support' && /^[\w.@-]+$/.test(rest) ? support(rest) : undefined
    if (!found) return new Response(null, { status: 404 })
    return Response.json(await found, { headers: { 'cache-control': `public, max-age=${HOUR}`, 'x-content-type-options': 'nosniff' } })
  } catch (error) {
    // Not found is an answer. All else is trouble at MDN, or on the way there.
    return new Response(null, { status: error === 404 || error instanceof URIError ? 404 : 502 })
  }
}

export default { fetch: answer }
