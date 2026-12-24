// Like ../lib/serve.mjs, but with Brotli, and with a slow network of its own:
// what Chromium throttles for a page does not apply to what its workers fetch.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, relative } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' }
export const brotli = (raw) => promisify(brotliCompress)(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24 } })

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]))
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

export async function serve(root) {
  const files = new Map(await Promise.all(walk(root).filter((p) => !p.endsWith('.br')).map(async (p) => {
    const raw = readFileSync(p)
    return ['/' + relative(root, p), { type: TYPES[extname(p)] ?? 'application/octet-stream', raw, body: existsSync(`${p}.br`) ? readFileSync(`${p}.br`) : await brotli(raw) }]
  })))
  /** `rate` in bytes per second, `rtt` in ms; 0 is as fast as it goes. `bytes` counts what was sent. */
  const net = { rate: 0, rtt: 0, bytes: 0 }
  const server = createServer(async (req, res) => {
    const file = files.get(req.url === '/' ? '/index.html' : req.url)
    if (!file) return res.writeHead(404).end()
    const { type, body } = file
    const { rate, rtt } = net
    net.bytes += body.length
    if (rtt) await sleep(rtt)
    res.writeHead(200, { 'content-type': type, 'content-encoding': 'br', 'content-length': body.length, 'cache-control': 'public, max-age=31536000' })
    if (!rate) return res.end(body)
    const start = performance.now()
    for (let sent = 0; sent < body.length;) {
      const next = sent + Math.ceil(rate / 50)
      res.write(body.subarray(sent, next))
      sent = next
      await sleep(Math.max(0, (sent / rate) * 1000 - (performance.now() - start)))
    }
    res.end()
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${server.address().port}/`, files, net, close: () => { server.closeAllConnections(); server.close() } }
}
