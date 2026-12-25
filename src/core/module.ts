export const parses = (js: string) => {
  try {
    new Function(js)
    return true
  } catch {
    return false
  }
}
/** Needs `<script type="module">`: it imports, exports or awaits outside of a function. Broken code with such a word fails either way. */
export const isModule = (js: string) => /\b(import|export|await)\b/.test(js) && !parses(js)
