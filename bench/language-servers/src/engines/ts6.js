// The last TypeScript written in JavaScript, with one file and the types of the browser.
import * as module from 'ts6'

const ts = module.default ?? module
let code = ''
let version = 0
let libs
const read = (file) => (file === '/main.js' ? code : libs[file.split('/').pop()])
const service = ts.createLanguageService({
  getCompilationSettings: () => ({ allowJs: true, checkJs: false, target: ts.ScriptTarget.ESNext, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts'], noEmit: true, types: [], skipLibCheck: true }),
  getScriptFileNames: () => ['/main.js'],
  getScriptVersion: (file) => (file === '/main.js' ? String(version) : '1'),
  getScriptSnapshot: (file) => (read(file) === undefined ? undefined : ts.ScriptSnapshot.fromString(read(file))),
  getCurrentDirectory: () => '/',
  getDefaultLibFileName: () => '/lib.esnext.d.ts',
  fileExists: (file) => read(file) !== undefined,
  readFile: read,
  directoryExists: () => true,
  getDirectories: () => [],
})
export const ready = fetch('/libs.json').then((r) => r.json()).then((json) => { libs = json })
export const run = (text, offset) => {
  code = text
  version++
  return service.getCompletionsAtPosition('/main.js', offset, {})?.entries ?? []
}
