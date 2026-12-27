// Dot <-> URL. Native deflate and base64url: nothing to download, and faster than
// the WASM and JS alternatives we measured (docs/research/r0003-codec.md).
import type { Dot } from './dot'

const VERSION = '1'

const pump = (input: Uint8Array<ArrayBuffer>, transform: GenericTransformStream) =>
  new Response(new Blob([input]).stream().pipeThrough(transform)).bytes()

/** Without a README the link is the same as before there were any: known dots are recognized by it. */
export async function encodeDot(dot: Dot): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify([dot.title, dot.html, dot.css, dot.js, ...(dot.md ? [dot.md] : [])]))
  const bytes = await pump(json, new CompressionStream('deflate-raw'))
  return VERSION + bytes.toBase64({ alphabet: 'base64url', omitPadding: true })
}

/** Throws on anything that is not a dot; the input is an untrusted link. */
export async function decodeDot(text: string): Promise<Dot> {
  if (text[0] !== VERSION) throw new Error('Unknown dot format')
  const bytes = Uint8Array.fromBase64(text.slice(1), { alphabet: 'base64url' })
  const data: unknown = JSON.parse(new TextDecoder().decode(await pump(bytes, new DecompressionStream('deflate-raw'))))
  if (!Array.isArray(data) || data.length < 4 || data.length > 5 || !data.every((s) => typeof s === 'string')) throw new Error('Not a dot')
  const [title, html, css, js, md = ''] = data as string[]
  return { title, html, css, js, md }
}
