// What /mdn answers, see server.ts, and how to ask it.

/** One section of a page: text, or a table that is asked for on its own. */
export type Part = { id: string; title: string; /** Below the one before it. */ sub: boolean; html?: string; support?: string; specs?: { url: string; title: string }[] }
export type Page = { slug: string; title: string; kind: string; /** When all main browsers had it, as a date. */ since: string; /** Some main browsers do not have it. */ limited: boolean; parts: Part[] }
export type Found = { slug: string; title: string }
/** The versions are those of `BROWSERS`. */
export type Compat = { features: { name: string; note: string; versions: string[] }[] }

export const BROWSERS = ['Chrome', 'Edge', 'Firefox', 'Safari', 'Chrome on Android', 'Safari on iOS']
export const MDN = 'https://developer.mozilla.org'
const DOCS = '/en-US/docs/'

export const pageUrl = (slug: string) => `${MDN}${DOCS}${slug}`
/** The page that a link leads to, if it is one of the English docs. */
export function slugOf(url: string) {
  const { origin, pathname } = new URL(url)
  return origin === MDN && pathname.startsWith(DOCS) ? decodeURIComponent(pathname.slice(DOCS.length)).replace(/\/$/, '') : ''
}

/** Throws the status, or 0 if there was no answer. */
async function ask<T>(path: string): Promise<T> {
  const response = await fetch(`/mdn/${path}`).catch(() => { throw 0 })
  if (!response.ok) throw response.status
  return response.json()
}
export const loadPage = (slug: string) => ask<Page>(`docs/${slug.split('/').map(encodeURIComponent).join('/')}`)
export const loadSupport = (query: string) => ask<Compat>(`support/${query}`)
export const searchPages = (query: string) => ask<Found[]>(`search?${new URLSearchParams({ q: query })}`)

const AREAS: [string, string][] = [['Web/CSS', 'CSS'], ['Web/HTML', 'HTML'], ['Web/JavaScript', 'JS'], ['Web/API', 'Web API'], ['Web/SVG', 'SVG'], ['Web/HTTP', 'HTTP'], ['Web/Accessibility', 'Accessibility'], ['Glossary', 'Glossary']]
/** What a page is about, in a word. */
export const areaOf = (slug: string) => AREAS.find(([start]) => slug.startsWith(start))?.[1] ?? 'Guide'
