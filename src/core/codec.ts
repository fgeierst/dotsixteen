// Pen <-> URL. Native deflate and base64url: nothing to download, and faster than
// the WASM and JS alternatives we measured (docs/PERFORMANCE.md).
import type { Pen } from './pen'

const VERSION = '1'

const pump = (input: Uint8Array<ArrayBuffer>, transform: GenericTransformStream) =>
  new Response(new Blob([input]).stream().pipeThrough(transform)).bytes()

export async function encodePen(pen: Pen): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify([pen.title, pen.html, pen.css, pen.js]))
  const bytes = await pump(json, new CompressionStream('deflate-raw'))
  return VERSION + bytes.toBase64({ alphabet: 'base64url', omitPadding: true })
}

/** Throws on anything that is not a pen; the input is an untrusted link. */
export async function decodePen(text: string): Promise<Pen> {
  if (text[0] !== VERSION) throw new Error('Unknown pen format')
  const bytes = Uint8Array.fromBase64(text.slice(1), { alphabet: 'base64url' })
  const data: unknown = JSON.parse(new TextDecoder().decode(await pump(bytes, new DecompressionStream('deflate-raw'))))
  if (!Array.isArray(data) || data.length !== 4 || !data.every((s) => typeof s === 'string')) throw new Error('Not a pen')
  const [title, html, css, js] = data as [string, string, string, string]
  return { title, html, css, js }
}
