export const parses = (js: string) => {
  try {
    new Function(js)
    return true
  } catch {
    return false
  }
}
const WORDS = /\b(import|export|await)\b/
/** Needs `<script type="module">`: it imports, exports or awaits outside of a function. Broken code with such a word fails either way. */
export const isModule = (js: string) => WORDS.test(js) && !parses(js)
/** Whether the page lets us use `new Function`. A content security policy may forbid it; then the worker has to parse. */
export const canParse = () => parses('')
/** Whether it could be a module at all. */
export const mayBeModule = (js: string) => WORDS.test(js)
