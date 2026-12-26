// What members does the expression before a dot have? Loaded by the worker when the JS editor is first used.
import { parse } from 'acorn'
import table from 'virtual:types'
import { engine } from './engine.ts'

export const createTypes = () => engine(table, parse)
