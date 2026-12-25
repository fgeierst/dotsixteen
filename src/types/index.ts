// What members does the expression before a dot have? Loaded by the worker when the JS editor is first used.
// It gets the parser from there, because importing it would split the worker's file.
import type { parse } from 'acorn'
import table from 'virtual:types'
import { engine } from './engine.ts'

export const createTypes = (parser: typeof parse) => engine(table, parser)
