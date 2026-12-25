/** It comes without types. Only what format.ts uses. */
declare module 'js-beautify' {
  type Tool = (code: string, options: Record<string, unknown>) => string
  const beautify: { html: Tool; css: Tool; js: Tool }
  export default beautify
}
