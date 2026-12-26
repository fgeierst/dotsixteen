// Shared by the fuzz tests: the seed, the number of runs, and how a failure is reported.
//   SEED=<n>        another seed; SEED=random picks one; SEED=<n>:<path> replays one failure
//   ITERATIONS=<n>  how many cases per test
import { fileURLToPath } from 'node:url'
import * as fc from 'fast-check'

const [first = '', ...path] = (process.env.SEED ?? '').split(':')
export const seed = first === 'random' ? Math.floor(Math.random() * 2 ** 31) : Number(first || 1)
if (!Number.isInteger(seed)) throw new Error(`SEED must be a whole number or "random", not ${first}`)
export const iterations = (usual) => Number(process.env.ITERATIONS || usual)

/** Checks a property, and on failure tells the smallest case and the command that replays it. */
export async function check(t, usual, property) {
  const report = (result) => {
    if (!result.failed) return t.diagnostic(`seed ${seed}, ${result.numRuns} cases`)
    const file = process.argv[1].replace(`${process.cwd()}/`, '')
    throw new Error(`${result.errorInstance?.message ?? 'Too many skipped cases'}

Smallest case, after ${result.numShrinks} steps: ${fc.stringify(result.counterexample)}
Replay it:  SEED=${result.seed}:${result.counterexamplePath} node --test --test-name-pattern='${t.name}' ${file}
Whole run:  SEED=${result.seed} ITERATIONS=${iterations(usual)} node --test ${file}
`, { cause: result.errorInstance })
  }
  await fc.assert(property, { seed, path: path.join(':'), numRuns: iterations(usual), noDefaultPlugins: true, plugins: [() => ({ onAllRunsComplete: report })] })
}

/**
 * For cases that run in a page: runs them there in groups, as asking for each takes longer than running it.
 * `run(input)` is a function for the page. Gives a function that has the answer for any input: known already,
 * or asked for now, as when a failure is made smaller.
 */
export async function ahead(page, usual, arbitrary, run) {
  const one = (input) => page.evaluate(run, input)
  if (path.length) return one
  const inputs = (await fc.sample(fc.property(arbitrary, () => true), { seed, numRuns: iterations(usual), noDefaultPlugins: true })).map(([input]) => input)
  const answers = new Map()
  for (let i = 0; i < inputs.length; i += 50) {
    const group = inputs.slice(i, i + 50)
    const results = await page.evaluate(([source, group]) => {
      const run = eval(`(${source})`)
      return group.map((input) => {
        try {
          return { value: run(input) }
        } catch {
          return {} // Fails again, by itself, when it is its turn.
        }
      })
    }, [run.toString(), group])
    results.forEach((result, k) => 'value' in result && answers.set(JSON.stringify(group[k]), result.value))
  }
  return (input) => answers.get(JSON.stringify(input)) ?? one(input)
}

/** So that skipping cases cannot quietly hollow out a test. Too few cases say nothing. */
export function mostlyChecked(checked, skipped, share) {
  if (path.length || checked + skipped < 100) return
  if (skipped > share * (checked + skipped)) throw new Error(`Only ${checked} of ${checked + skipped} were fully checked`)
}

/** Bundles modules of the app into one script that defines `global`, for a page or a vm. */
export async function bundle(global, source, plugins = []) {
  const { build, loadConfigFromFile } = await import('vite')
  const root = fileURLToPath(new URL('..', import.meta.url))
  // Of the app's own plugins, only those that the code cannot do without.
  const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' }, undefined, root)
  const tables = config.plugins.flat().filter((p) => /^(names|abbreviations)$/.test(p?.name))
  const entry = '\0fuzz-entry'
  const { output } = (await build({
    configFile: false,
    logLevel: 'error',
    root,
    plugins: [{ name: 'entry', enforce: 'pre', resolveId: (id) => (id.endsWith('fuzz-entry') ? entry : null), load: (id) => (id === entry ? source : null) }, ...tables, ...plugins],
    build: { write: false, minify: false, target: 'esnext', lib: { entry: 'fuzz-entry', formats: ['iife'], name: global, fileName: 'fuzz', cssFileName: 'fuzz' } },
  }))[0]
  return { js: output.find((o) => o.type === 'chunk').code, css: output.find((o) => o.fileName.endsWith('.css'))?.source ?? '' }
}
