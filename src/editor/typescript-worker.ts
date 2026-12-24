// Runs the TypeScript compiler. Its WebAssembly interface is experimental, so both packages have a fixed version.
import { API, type Snapshot } from 'typescript/async'
import { instantiateWasm, WasmTransport } from 'typescript/wasm'

const FILE = '/main.js'
const CONFIG = '/tsconfig.json'
// Also for updates: a snapshot without it keeps the old text, and the compiler fails on offsets beyond its end.
const openProjects = [CONFIG]

const start = async () => {
  // Packed by the build, not by the server: unpacked it is larger than what Cloudflare takes.
  const response = await fetch(self.name)
  if (!response.ok) throw new Error(`The compiler did not load: ${response.status}`)
  const unpacked = response.body!.pipeThrough(new DecompressionStream('gzip'))
  // Compiles while it loads.
  const module = await WebAssembly.compileStreaming(new Response(unpacked, { headers: { 'content-type': 'application/wasm' } }))
  const transport = new WasmTransport({ instance: await instantiateWasm(module, { stderr: (text) => console.error(text) }), cwd: '/' })
  transport.setFile(CONFIG, JSON.stringify({ compilerOptions: { allowJs: true, target: 'esnext', lib: ['esnext', 'dom'], noEmit: true, types: [] }, files: ['main.js'] }))
  transport.setFile(FILE, '')
  return new API({ transport })
}

const starting = start()
let snapshot: Snapshot | undefined

async function namesAt(text: string, offset: number) {
  const api = await starting
  const fileSystem = { kind: 'layer' as const, files: { [FILE]: text } }
  const next: Snapshot = snapshot
    ? await snapshot.update({ openProjects, fileNotifications: { changed: [FILE] }, fileSystem })
    : await api.createSnapshot({ openProjects, fileSystem })
  await snapshot?.dispose()
  snapshot = next
  const found = await next.getProjects()[0].languageService.getCompletionsAtPosition(FILE, offset)
  const order = (entry: { sortText?: string }) => entry.sortText ?? ''
  return (found?.entries ?? [])
    // Others would need more than their name, such as brackets.
    .filter(({ name, insertText = name }) => insertText === name && /^[\w$]+$/.test(name))
    .sort((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0))
    .map(({ name }) => name)
}

let newest = 0
/** One after the other: each builds on the snapshot before it. */
let queue: Promise<unknown> = starting

addEventListener('message', ({ data: { id, text, offset } }) => {
  newest = id
  queue = queue.then(async () => {
    // While it was loading, more was typed. Only the last question still matters.
    postMessage({ id, names: id === newest ? await namesAt(text, offset) : [] })
  }).catch((error) => postMessage({ id, error: String(error) }))
})
