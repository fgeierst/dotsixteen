// Which compressor should pack a dot into its link? Native, JS or WebAssembly.
import { acorn } from './acorn.js'
const pump = (bytes, t) => new Response(new Blob([bytes]).stream().pipeThrough(t)).bytes()
const te = new TextEncoder()
const td = new TextDecoder()

// `load` covers download and compile/instantiate; the first call after it is timed separately.
const CODECS = {
  'native deflate-raw': async () => ({ enc: (s) => pump(te.encode(s), new CompressionStream('deflate-raw')), dec: async (b) => td.decode(await pump(b, new DecompressionStream('deflate-raw'))) }),
  'fflate (JS)': async () => { const f = await import('./fflate.js'); return { enc: (s) => f.deflateSync(te.encode(s), { level: 6 }), dec: (b) => td.decode(f.inflateSync(b)) } },
  'lz-string (JS)': async () => { const lz = (await import('lz-string')).default; return { enc: (s) => lz.compressToUint8Array(s), dec: (b) => lz.decompressFromUint8Array(b) } },
  'brotli (WASM) q5': async () => { const b = await (await import('brotli-wasm')).default; return { enc: (s) => b.compress(te.encode(s), { quality: 5 }), dec: (x) => td.decode(b.decompress(x)) } },
  'brotli (WASM) q11': async () => { const b = await (await import('brotli-wasm')).default; return { enc: (s) => b.compress(te.encode(s), { quality: 11 }), dec: (x) => td.decode(b.decompress(x)) } },
}
window.names = Object.keys(CODECS)
// Real code, not repeated filler, which would flatter every compressor.
window.runCodec = async (name, sizes, reps) => {
  const time = async (f) => { const t = performance.now(); const r = await f(); return [performance.now() - t, r] }
  const [load, codec] = await time(CODECS[name])
  const out = { load, sizes: {} }
  for (const size of sizes) {
    const text = JSON.stringify(['Dot', '', '', acorn.slice(20_000, 20_000 + size)])
    const e = [], d = []
    let bytes
    for (let i = 0; i < reps; i++) {
      const [te1, b] = await time(() => codec.enc(text)); e.push(te1); bytes = b
      const [td1, s] = await time(() => codec.dec(b)); d.push(td1)
      if (s !== text) throw new Error(`${name} does not round-trip`)
    }
    out.sizes[size] = { first: e[0], enc: e.sort((a, b) => a - b)[reps >> 1], dec: d.sort((a, b) => a - b)[reps >> 1], link: Math.ceil(bytes.length * 4 / 3) }
  }
  return out
}
