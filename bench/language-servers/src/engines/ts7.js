// The Go compiler as WebAssembly. Its API is experimental, so the version is pinned.
import { API } from 'typescript/async'
import { instantiateWasm, WasmTransport } from 'typescript/wasm'

const CONFIG = JSON.stringify({ compilerOptions: { allowJs: true, target: 'esnext', lib: ['esnext', 'dom'], noEmit: true, types: [] }, files: ['main.js'] })
// Also for updates: a snapshot without it keeps the old text, and the compiler panics on offsets beyond its end.
const openProjects = ['/tsconfig.json']
let api
let snapshot

export const ready = (async () => {
  const instance = await instantiateWasm(await WebAssembly.compileStreaming(fetch('/tsc.wasm')), { stderr: (text) => console.error(text) })
  const transport = new WasmTransport({ instance, cwd: '/' })
  transport.setFile('/tsconfig.json', CONFIG)
  transport.setFile('/main.js', '')
  api = new API({ transport })
})()
export const run = async (text, offset) => {
  const fileSystem = { kind: 'layer', files: { '/main.js': text } }
  const next = snapshot
    ? await snapshot.update({ openProjects, fileNotifications: { changed: ['/main.js'] }, fileSystem })
    : await api.createSnapshot({ openProjects, fileSystem })
  await snapshot?.dispose()
  snapshot = next
  const found = await snapshot.getProjects()[0].languageService.getCompletionsAtPosition('/main.js', offset)
  return found?.entries ?? []
}
