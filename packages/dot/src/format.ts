// Tidies up code: indentation, spaces and line breaks. Quotes, semicolons and long lines stay as they were
// written. Runs in the worker, which loads it when it is first needed. Why js-beautify: see docs/research/r0012-formatters.md.
import beautify from 'js-beautify'

const COMMON = { indent_size: 2, max_preserve_newlines: 2, wrap_line_length: 0 }
const TOOLS = {
  html: (code: string) => beautify.html(code, { ...COMMON, wrap_attributes: 'preserve' }),
  css: (code: string) => beautify.css(code, COMMON),
  js: (code: string) => beautify.js(code, COMMON),
}
type Code = Partial<Record<keyof typeof TOOLS, string>>

const letters = (code: string) => code.replace(/\s+/g, '')

/**
 * Changes nothing but whitespace: the cursor is found again by that, and half-typed code survives it.
 * Or else refuses: js-beautify loses the comment in a/* b *\/`c`, for example.
 */
export function format(code: Code): Code {
  return Object.fromEntries(Object.entries(code).map(([language, before]) => {
    const after = TOOLS[language as keyof typeof TOOLS](before)
    if (letters(after) !== letters(before)) throw new Error(`More than spaces would change in the ${language.toUpperCase()}`)
    return [language, after]
  }))
}
