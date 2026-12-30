// Binary v2 codec for dots with attached JPEG/SVG files, HTML/CSS URL rewriting, and in-iframe JS file shim.
// Loaded on demand so text-only dots pay zero startup bytes for attachment handling.
import { isAttachmentName, isAttachmentType, matchesAttachmentType, MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES, rewriteCss, rewriteHtml, dataUrlMap } from './assets'
import type { Attachment, Dot } from './dot'

export { dataUrlMap, rewriteCss, rewriteHtml }

const MAX_CODE_BYTES = 2_000_000

/**
 * Injected into a dot's `<head>` only when it has attached files.
 * Resolves relative attached filenames for `fetch()`, `img.src = ...`, and `setAttribute()`.
 */
export function fileShim(files: Record<string, string>) {
  const resolve = (raw: string) => {
    if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw)) return
    const clean = raw.trim().replace(/^(?:\.\/)+/, '')
    const cut = clean.search(/[?#]/)
    const path = cut < 0 ? clean : clean.slice(0, cut)
    const hit = files[path]
    if (!hit) return
    if (cut < 0) return hit
    const suffix = clean.slice(cut)
    return suffix[0] === '#' && hit.includes('#') ? hit.slice(0, hit.indexOf('#')) + suffix : hit + suffix
  }
  const realFetch = self.fetch.bind(self)
  self.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const hit = typeof input === 'string' ? resolve(input) : undefined
    return realFetch(hit ?? input, init)
  }) as typeof fetch
  const imgSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
  if (imgSrc?.set) {
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...imgSrc,
      set(value: string) {
        imgSrc.set!.call(this, resolve(String(value)) ?? value)
      },
    })
  }
  const setAttr = Element.prototype.setAttribute
  Element.prototype.setAttribute = function (name: string, value: string) {
    const hit = /^(src|poster|href)$/i.test(name) ? resolve(String(value)) : undefined
    return setAttr.call(this, name, hit ?? value)
  }
}

const V2 = '2'

const pump = (input: Uint8Array<ArrayBuffer>, transform: GenericTransformStream) =>
  new Response(new Blob([input]).stream().pipeThrough(transform)).bytes()

/** Decompresses a deflate-raw stream while aborting immediately if output exceeds `limit` bytes (prevents zip/deflate bombs). */
async function inflateBounded(input: Uint8Array<ArrayBuffer>, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) {
        await reader.cancel()
        throw new Error('Not a dot')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const chunk of chunks) {
    out.set(chunk, at)
    at += chunk.byteLength
  }
  return out
}

/** Packs text + attached files into a v2 binary link. SVGs are deflated; JPEGs go in raw. */
export async function encodeV2(code: Uint8Array<ArrayBuffer>, files: readonly Attachment[]): Promise<string> {
  const encoder = new TextEncoder()
  const parts: { name: Uint8Array; typeCode: number; payload: Uint8Array }[] = []
  let total = 4 + code.byteLength + 1
  for (const f of files) {
    const name = encoder.encode(f.name)
    const isSvg = f.type === 'image/svg+xml'
    const payload = isSvg ? await pump(f.data, new CompressionStream('deflate-raw')) : f.data
    parts.push({ name, typeCode: isSvg ? 1 : 0, payload })
    total += 1 + name.byteLength + 1 + 4 + payload.byteLength
  }
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  let at = 0
  view.setUint32(at, code.byteLength); at += 4
  out.set(code, at); at += code.byteLength
  out[at++] = parts.length
  for (const p of parts) {
    out[at++] = p.name.byteLength
    out.set(p.name, at); at += p.name.byteLength
    out[at++] = p.typeCode
    view.setUint32(at, p.payload.byteLength); at += 4
    out.set(p.payload, at); at += p.payload.byteLength
  }
  return V2 + out.toBase64({ alphabet: 'base64url', omitPadding: true })
}

/** Unpacks a v2 binary link into a Dot with its validated attachments. */
export async function decodeV2(bytes: Uint8Array<ArrayBuffer>, parseText: (raw: Uint8Array) => Omit<Dot, 'files'>): Promise<Dot> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let at = 0
  const take = (n: number) => {
    if (n < 0 || at + n > bytes.byteLength) throw new Error('Not a dot')
    return bytes.slice(at, (at += n))
  }
  if (bytes.byteLength < 5) throw new Error('Not a dot')
  const codeLen = view.getUint32(at); at += 4
  const dot = parseText(await inflateBounded(take(codeLen), MAX_CODE_BYTES))
  if (at >= bytes.byteLength) throw new Error('Not a dot')
  const count = bytes[at++]
  if (count > MAX_FILES) throw new Error('Not a dot')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const seen = new Set<string>()
  const files: Attachment[] = []
  let sum = 0
  for (let i = 0; i < count; i++) {
    if (at >= bytes.byteLength) throw new Error('Not a dot')
    const nameLen = bytes[at++]
    const name = decoder.decode(take(nameLen))
    if (at + 5 > bytes.byteLength) throw new Error('Not a dot')
    const typeCode = bytes[at++]
    const type = typeCode === 0 ? 'image/jpeg' : typeCode === 1 ? 'image/svg+xml' : ''
    const lower = name.toLowerCase()
    if (!isAttachmentType(type) || !isAttachmentName(name) || !matchesAttachmentType(name, type) || seen.has(lower)) throw new Error('Not a dot')
    seen.add(lower)
    const dataLen = view.getUint32(at); at += 4
    const raw = take(dataLen)
    const remaining = Math.min(MAX_FILE_BYTES, MAX_TOTAL_BYTES - sum)
    const data = typeCode === 1 ? await inflateBounded(raw, remaining) : raw
    if (data.byteLength > remaining) throw new Error('Not a dot')
    sum += data.byteLength
    files.push({ name, type, data })
  }
  if (at !== bytes.byteLength) throw new Error('Not a dot')
  return files.length ? { ...dot, files } : dot
}
