// Leaves out of acorn what the browser can do itself, a third of it: which letters a name can have, and checking regular expressions.
// That code runs in the same browser, so it is also the better judge.
import type { Plugin } from 'vite'

/** Stops the build if acorn has changed, so that nobody gets a parser that was cut in the wrong place. */
const find = (code: string, text: string) => {
  const at = code.indexOf(text)
  if (at < 0 || code.indexOf(text, at + 1) >= 0) throw new Error(`acorn has changed, so packages/dot/build/acorn.ts has to as well. Not there exactly once: ${text}`)
  return at
}
/** Replaces what is from `from` up to `to`, which stays. */
const swap = (code: string, from: string, to: string, by: string) => {
  const start = find(code, from), end = find(code, to)
  if (end <= start) throw new Error(`acorn has changed: ${to} is before ${from}`)
  return code.slice(0, start) + by + code.slice(end)
}

/** `code` is acorn.mjs. */
export const slim = (code: string) => {
  // The tables of letters
  code = swap(code, 'var astralIdentifierCodes = ', '// Reserved word lists', '')
  code = swap(code, 'var nonASCIIidentifierStart = ', '// Test whether a given character code starts an identifier.', String.raw`var identifierStart = /^\p{ID_Start}$/u, identifierChar = /^[\p{ID_Continue}\u200c\u200d]$/u;
`)
  // At the end of the code, `code` is NaN.
  const test = (name: string) => `  return code >= 0xaa && (code <= 0xffff || astral !== false) && ${name}.test(String.fromCodePoint(code))\n}\n\n`
  code = swap(code, '  if (code <= 0xffff) { return code >= 0xaa && nonASCIIidentifierStart.', '// Test whether a given character is part of an identifier.', test('identifierStart'))
  code = swap(code, '  if (code <= 0xffff) { return code >= 0xaa && nonASCIIidentifier.', '// ## Token types', test('identifierChar'))
  // The checker of regular expressions, with its own tables
  code = swap(code, '// This file contains Unicode properties', '// Object type used to represent tokens.', '')
  return swap(code, '  // Validate pattern\n', '  return this.finishToken(types$1.regexp', `  var value;
  try { value = new RegExp(pattern, flags); } catch (e) { this.raise(start, e.message); }
`)
}

/** For the worker, the only one with acorn. `vite` alone serves all of acorn. */
export const slimAcorn = (): Plugin => ({
  name: 'slim-acorn',
  apply: 'build',
  transform: (code, id) => (/\/acorn\/dist\/acorn\.m?js$/.test(id) ? { code: slim(code), map: null } : null),
})
