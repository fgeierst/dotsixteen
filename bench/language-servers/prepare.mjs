// Puts into public/ what TypeScript loads besides its code: the types of the browser, and the compiler as WebAssembly.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { brotli } from './serve.mjs'

const require = createRequire(import.meta.url)
mkdirSync('public', { recursive: true })

const ts = require('ts6')
const from = dirname(require.resolve('ts6'))
// Without its comments, the library is less than half as large.
const printer = ts.createPrinter({ removeComments: true })
const libs = {}
const collect = (file) => {
  if (libs[file]) return
  const text = readFileSync(join(from, file), 'utf8')
  const references = [...text.matchAll(/^\/\/\/ <reference lib="([^"]+)"/gm)].map(([, name]) => name)
  libs[file] = references.map((name) => `/// <reference lib="${name}" />\n`).join('') + printer.printFile(ts.createSourceFile(file, text, ts.ScriptTarget.Latest))
  for (const name of references) collect(`lib.${name}.d.ts`)
}
collect('lib.esnext.d.ts')
collect('lib.dom.d.ts')
writeFileSync('public/libs.json', JSON.stringify(libs))

// As a server would: takes minutes, so only once.
if (!existsSync('public/tsc.wasm.br')) {
  console.log('Compressing 54 MB of WebAssembly, once …')
  const wasm = readFileSync(join(dirname(require.resolve('@typescript/typescript-wasip1-wasm/package.json')), 'lib/tsc.wasm'))
  writeFileSync('public/tsc.wasm', wasm)
  writeFileSync('public/tsc.wasm.br', await brotli(wasm))
}
