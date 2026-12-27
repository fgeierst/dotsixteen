// Tiny static server for benchmarks: gzip precompressed in memory, a day of cache for hashed assets.
// In-memory so disk I/O never shows up in a measurement.
import { createServer } from 'node:http'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, relative, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? walk(p) : [p]
})

const read = (root) => new Map(walk(root).map((p) => {
  const raw = readFileSync(p)
  return ['/' + relative(root, p).split(sep).join('/'), { type: TYPES[extname(p)] ?? 'application/octet-stream', body: gzipSync(raw, { level: 9 }) }]
}))

export async function serve(root) {
  let files = read(root)
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname
    const file = files.get(path.endsWith('/') ? path + 'index.html' : path)
    // As in _headers, which Cloudflare also applies to a 404.
    const cache = { 'cache-control': path.includes('/assets/') ? 'public, max-age=86400' : 'no-cache' }
    if (!file) return res.writeHead(404, cache).end()
    res.writeHead(200, {
      ...(path.startsWith('/embed/') && { 'access-control-allow-origin': '*' }), // As in _headers.
      'content-type': file.type,
      'content-encoding': 'gzip',
      'content-length': file.body.length,
      ...cache,
    }).end(file.body)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}`, deploy: (root) => { files = read(root) }, close: () => { server.closeAllConnections(); server.close() } }
}
