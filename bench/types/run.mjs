// How often do the suggestions of packages/dot/src/types agree with TypeScript 7?   node bench/types/run.mjs [-v]
// Takes every `a.b` in the samples as it is while typing, with one letter of b, and asks both.
//   dev: the engine was written with these. holdout: only scored against meanwhile. fresh: written after it.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse } from 'acorn'
import { makeTypes } from '../../packages/dot/build/types.ts'
import { engine } from '../../packages/dot/src/types/engine.ts'
import { quantile } from '../lib/stats.mjs'

const { API } = await import(pathToFileURL(join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'dist/api/async/api.js')))
const dir = mkdtempSync(join(tmpdir(), 'types-'))
const file = join(dir, 'main.js')
writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { allowJs: true, target: 'esnext', lib: ['esnext', 'dom'], noEmit: true, types: [] }, files: ['main.js'] }))
const api = new API({ cwd: dir })
/** The members that TypeScript lists. What it only guesses, because the type is not known, sorts later. */
async function reference(code, offset) {
  writeFileSync(file, code)
  const snapshot = await api.createSnapshot({ openProjects: [join(dir, 'tsconfig.json')] })
  const found = await snapshot.getProjects()[0].languageService.getCompletionsAtPosition(file, offset)
  await snapshot.dispose()
  return (found?.entries ?? []).filter((e) => (e.sortText ?? '') < '18').map((e) => e.name)
}

// The properties of CSS come from the browser (complete.ts). There is none here, so take the list of VS Code.
const { getDefaultCSSDataProvider } = createRequire(import.meta.url)('vscode-css-languageservice')
const styleNames = getDefaultCSSDataProvider().provideProperties().map((p) => p.name).filter((n) => n[0] !== '-').map((n) => n.replace(/-./g, (c) => c[1].toUpperCase()))
const { names } = engine(makeTypes(), parse)
const members = (code, offset) => {
  const found = names(code, offset)
  return found.includes('setProperty') ? [...found, ...styleNames] : found
}
for (const set of ['dev', 'holdout', 'fresh']) {
  const count = { typed: 0, found: 0, same: 0, untyped: 0, more: 0, wrong: 0 }
  const times = []
  const from = new URL(`${set}/`, import.meta.url)
  for (const name of readdirSync(from)) {
    const code = readFileSync(new URL(name, from), 'utf8')
    const dots = new Map()
    JSON.stringify(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }), (_, v) => {
      if (v?.type === 'MemberExpression' && !v.computed && v.property.type === 'Identifier') dots.set(v.property.start, v.property.name)
      return typeof v === 'bigint' ? null : v
    })
    for (const [at, word] of dots) {
      const typing = code.slice(0, at + 1) + code.slice(at + word.length)
      const should = new Set(await reference(typing, at + 1))
      const start = performance.now()
      const is = new Set(members(typing, at + 1))
      times.push(performance.now() - start)
      const known = should.has(word)
      count[known ? 'typed' : 'untyped']++
      if (is.has(word)) count[known ? 'found' : 'more']++
      else if (is.size) count.wrong++
      if (known && is.intersection(should).size > 0.9 * is.union(should).size) count.same++
      if (!is.has(word) && process.argv.includes('-v')) console.log(`${set}/${name}:${code.slice(0, at).split('\n').length} .${word}${known ? '' : ', TypeScript does not know it either'}${is.size ? ', wrong type' : ''}`)
    }
  }
  console.log(`${set.padEnd(8)} knows ${count.found} of the ${count.typed} that TypeScript knows, ${count.same} with the same list; ${count.more} of the ${count.untyped} that it does not; ${count.wrong} wrong; median ${quantile(times, 0.5).toFixed(2)} ms`)
}
rmSync(dir, { recursive: true })
process.exit() // The API keeps its process open.
