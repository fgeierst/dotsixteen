// The abbreviations of Emmet, without its code, as the table that src/editor/emmet.ts reads.
import { resolveConfig } from 'emmet'
import type { Abbreviations } from '../src/editor/emmet.ts'

export function makeAbbreviations(): Abbreviations {
  const { snippets, variables, options } = resolveConfig({ type: 'markup' })
  const html: Record<string, string> = {}
  for (const snippet of new Set(Object.values(snippets))) {
    const names = Object.keys(snippets).filter((name) => snippets[name] === snippet && name !== snippet)
    if (names.length) html[names.join('|')] = snippet.replace(/\$\{([a-z]+)\}/g, (_, name) => variables[name])
  }
  const css = resolveConfig({ type: 'stylesheet' }).snippets
  return {
    html,
    // Whole rules, which start with `@`, never expand where only declarations do.
    css: Object.fromEntries(Object.entries(css).filter(([name]) => !name.startsWith('@')).sort(([a], [b]) => (a < b ? -1 : 1))),
    inlineElements: options.inlineElements.join(' '),
    booleanAttributes: options['output.booleanAttributes'].join(' '),
    unitless: options['stylesheet.unitless'].join(' '),
  }
}
