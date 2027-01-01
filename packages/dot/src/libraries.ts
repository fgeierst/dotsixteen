// Each run of a dot gets a new opaque origin, and browsers keep no cache for those: a library from a CDN would be downloaded
// again at every edit, while the edit waits. So the page that waits to be the next result loads them ahead of time.
import type { Dot } from './dot'
import type { Frame } from './preview'

/** What a run has loaded, as the bridge tells it: its script elements, and all that came from elsewhere, with what asked for it. */
type Libraries = [scripts: [type: string, url: string, crossOrigin: string | null, integrity: string][], loaded: [url: string, initiator: string][]]

/** More is not worth it. */
const MOST = 60

/** The addresses that the dot names. */
const addresses = ({ html, js }: Dot) => (html + js).match(/https?:\/\/[^\s"'`<>]+/g)?.join() ?? ''

/**
 * Keeps links that load them without running them. The dot can claim anything, and the next page may be that of another dot: nothing
 * but an address gets through, and the browser writes the HTML.
 * `before`: what ran last. If the addresses have changed since, what came ahead of time may no longer be needed.
 */
export function remember(frame: Frame, libraries: unknown, before: Frame | null) {
  const [scripts, loaded] = (Array.isArray(libraries) ? libraries : []).map((list) => (Array.isArray(list) ? list.filter(Array.isArray) : [])) as Partial<Libraries>
  if (!scripts || !loaded) return
  const same = !!before && addresses(before.dot) === addresses(frame.dot)
  const links = new Map<string, string>()
  const add = (rel: string, url: string, more: Partial<HTMLLinkElement> = {}) => {
    if (!/^https?:/.test(url) || links.has(url) || links.size === MOST) return
    const link = Object.assign(document.createElement('link'), { rel, href: url }, more)
    links.set(url, link.outerHTML)
  }
  for (const [type, url, crossOrigin, integrity] of scripts) {
    // `null` would become a value.
    if (type !== 'module') add('preload', String(url), { as: 'script', ...(crossOrigin != null && { crossOrigin: String(crossOrigin) }), ...(integrity && { integrity: String(integrity) }) })
  }
  // `other`: that run had it ahead of time.
  if (scripts.some(([type]) => type === 'module')) for (const [url, by] of loaded) if (by === 'script' || (by === 'other' && same)) add('modulepreload', String(url))
  frame.preloads = [...links.values()].join('')
}
