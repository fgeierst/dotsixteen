// What members does the expression before a dot have? Loaded by the worker when the JS editor is first used.
// It gets the parser from there, because importing it would split the worker's file.
import type { parse } from 'acorn'
import common from 'virtual:types'
import { engine, type Options } from './engine.ts'

/** Half of the table is about what few dots use, such as WebGL. It is loaded when an answer needs it. */
export const createTypes = (parser: typeof parse) => {
  const types = engine(common, parser)
  let rare: Promise<void> | undefined
  return {
    names: async (text: string, offset: number, options: Options) => {
      const names = types.names(text, offset, options)
      if (!types.missing.size) return names
      try {
        await (rare ??= import('virtual:types-rare').then((m) => types.add(m.default)))
      } catch {
        rare = undefined // Offline, perhaps. The next dot tries again.
        return names
      }
      return types.names(text, offset, options)
    },
  }
}
