// Limits, validation and URL rewriting for attached JPEG and SVG files.
import type { Attachment, AttachmentType } from './dot'

export const MAX_FILES = 5
export const MAX_FILE_BYTES = 350_000
export const MAX_TOTAL_BYTES = 500_000

const ALLOWED_TYPES: ReadonlySet<string> = new Set<AttachmentType>(['image/jpeg', 'image/svg+xml'])
const VALID_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}\.(jpe?g|svg)$/i

export const isAttachmentType = (type: string): type is AttachmentType => ALLOWED_TYPES.has(type)
export const isAttachmentName = (name: string) => VALID_NAME.test(name)
export const matchesAttachmentType = (name: string, type: AttachmentType) =>
  type === 'image/svg+xml' ? /\.svg$/i.test(name) : /\.jpe?g$/i.test(name)

export const totalBytes = (files: readonly Attachment[] = []) => files.reduce((sum, f) => sum + f.data.byteLength, 0)

export function formatBytes(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${Math.max(1, Math.round(bytes / 1024))} kB`
}

/** Turns any filename into a safe flat filename, keeping its extension and avoiding collisions. */
export function cleanName(raw: string, type: AttachmentType, existing: readonly Attachment[] = []): string {
  const ext = type === 'image/svg+xml' ? '.svg' : '.jpg'
  const base = raw
    .replace(/^.*[/\\]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^[^a-zA-Z0-9]+|-+$/g, '')
    .slice(0, 64) || 'image'
  const taken = new Set(existing.map((f) => f.name.toLowerCase()))
  let candidate = `${base}${ext}`
  let n = 2
  while (taken.has(candidate.toLowerCase())) candidate = `${base}-${n++}${ext}`
  return candidate
}

/** Turns an attachment into a `data:` URL (for `toHtml()` export, `picture.ts`, and initial `srcdoc` fallback). */
export function toDataUrl(file: Attachment): string {
  return `data:${file.type};base64,${file.data.toBase64()}`
}

/** Normalizes `./isar.jpg` or `isar.jpg` to the map key `isar.jpg`, returning undefined for external/data/blob URLs. */
const lookup = (raw: string, map: ReadonlyMap<string, string>) => {
  const trimmed = raw.trim()
  if (!trimmed || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(trimmed)) return
  const clean = trimmed.replace(/^(?:\.\/)+/, '')
  const [path, suffix = ''] = clean.split(/(?=[?#])/, 2)
  const hit = map.get(path)
  if (!hit) return
  if (!suffix) return hit
  // Reject characters that could break out of CSS url(...) or HTML attribute quotes.
  if (/["')\\<>\s]/.test(suffix)) return
  // If the mapped URL already carries a readable `#filename` fragment and the caller passed a fragment (e.g. SVG `#id`),
  // replace the readable fragment with the caller's fragment so `#id` works properly.
  if (suffix[0] === '#' && hit.includes('#')) return hit.slice(0, hit.indexOf('#')) + suffix
  return hit + suffix
}

/** Rewrites relative `url(...)` references in CSS that match attached filenames. */
export function rewriteCss(css: string, map: ReadonlyMap<string, string>, quote = '"'): string {
  if (!map.size || !css) return css
  return css.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s'"]+))\s*\)/gi, (all, dq, sq, bare) => {
    const raw = dq ?? sq ?? bare ?? ''
    const resolved = lookup(raw, map)
    if (!resolved) return all
    return `url(${quote}${resolved}${quote})`
  })
}

const rewriteSrcset = (value: string, map: ReadonlyMap<string, string>) =>
  value.split(',').map((part) => {
    const m = /^(\s*)(\S+)([\s\S]*)$/.exec(part)
    if (!m) return part
    const resolved = lookup(m[2], map)
    return resolved ? `${m[1]}${resolved}${m[3]}` : part
  }).join(',')

/** Rewrites relative HTML attribute URLs (`src`, `srcset`, `poster`, `href` on `<image>`/`<use>`, inline `style="url(...)"`). */
export function rewriteHtml(html: string, map: ReadonlyMap<string, string>): string {
  if (!map.size || !html) return html
  const rewriteAttr = (all: string, name: string, quote: string, value: string) => {
    if (/^srcset$/i.test(name)) {
      const next = rewriteSrcset(value, map)
      return next === value ? all : `${name}=${quote}${next}${quote}`
    }
    if (/^style$/i.test(name)) {
      // Use the opposite quote inside url(...) so we never break out of the outer HTML style attribute.
      const next = rewriteCss(value, map, quote === '"' ? "'" : '"')
      return next === value ? all : `${name}=${quote}${next}${quote}`
    }
    const resolved = lookup(value, map)
    return resolved ? `${name}=${quote}${resolved}${quote}` : all
  }
  return html.replace(/<!--[^]*?-->|<([a-z][\w:-]*)(\s(?:"[^"]*"|'[^']*'|[^>"'])*)>/gi, (all, tag?: string, attrs?: string) => {
    if (!tag || !attrs) return all
    const lower = tag.toLowerCase()
    const pattern = lower === 'image' || lower === 'use'
      ? /\b(href|xlink:href|style)\s*=\s*(["'])([^"']*)\2/gi
      : /\b(src|srcset|poster|style)\s*=\s*(["'])([^"']*)\2/gi
    const next = attrs.replace(pattern, rewriteAttr)
    return next === attrs ? all : `<${tag}${next}>`
  })
}

export function dataUrlMap(files: readonly Attachment[] = []): Map<string, string> {
  return new Map(files.map((f) => [f.name, toDataUrl(f)]))
}
