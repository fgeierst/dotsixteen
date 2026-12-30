// Dot <-> URL. Native deflate and base64url: nothing to download, and faster than
// the WASM and JS alternatives we measured (docs/research/r0003-codec.md).
// v1: text-only dots (unchanged links). v2: dots with attached files, loaded lazily via files-runtime.ts.
import type { Dot } from './dot'

const V1 = '1'
const V2 = '2'

const pump = (input: Uint8Array<ArrayBuffer>, transform: GenericTransformStream) =>
  new Response(new Blob([input]).stream().pipeThrough(transform)).bytes()

const encodeText = (dot: Dot) =>
  new TextEncoder().encode(JSON.stringify([dot.title, dot.html, dot.css, dot.js, ...(dot.md ? [dot.md] : [])]))

function parseText(raw: Uint8Array): Omit<Dot, 'files'> {
  const data: unknown = JSON.parse(new TextDecoder().decode(raw))
  if (!Array.isArray(data) || data.length < 4 || data.length > 5 || !data.every((s) => typeof s === 'string')) throw new Error('Not a dot')
  const [title, html, css, js, md = ''] = data as string[]
  return { title, html, css, js, md }
}

/** Without attachments or a README the link is identical to v1: known dots are recognized by it. */
export async function encodeDot(dot: Dot): Promise<string> {
  const code = await pump(encodeText(dot), new CompressionStream('deflate-raw'))
  if (!dot.files?.length) return V1 + code.toBase64({ alphabet: 'base64url', omitPadding: true })
  return (await import('./files-runtime')).encodeV2(code, dot.files)
}

/** Throws on anything that is not a dot; the input is an untrusted link. */
export async function decodeDot(text: string): Promise<Dot> {
  const version = text[0]
  if (version !== V1 && version !== V2) throw new Error('Unknown dot format')
  const bytes = Uint8Array.fromBase64(text.slice(1), { alphabet: 'base64url' })
  if (version === V1) return parseText(await pump(bytes, new DecompressionStream('deflate-raw')))
  return (await import('./files-runtime')).decodeV2(bytes, parseText)
}
