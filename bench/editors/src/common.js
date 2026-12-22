// Every candidate gets the same three panes and the same feature floor:
// HTML/CSS/JS highlighting, line numbers, undo, auto-indent, bracket closing.
const S = {
  html: '<section class="card">\n  <h2 id="t">Hello</h2>\n  <p>Some <b>bold</b> text &amp; more</p>\n</section>\n',
  css: '.card > h2 {\n  color: #e34c26;\n  padding: calc(1rem + 2px);\n  transition: color .2s ease;\n}\n',
  js: 'const el = document.querySelector("#t")\nfunction tick(n) {\n  // update the title\n  el.textContent = `Count ${n + 1}`\n  return n > 10 ? null : setTimeout(() => tick(n + 1), 1000)\n}\n',
}
const bytes = +(new URLSearchParams(location.search).get('bytes') ?? 1000)
const fill = (s) => s.repeat(Math.max(1, Math.round(bytes / s.length)))
export const LANGS = ['html', 'css', 'js']
/** mount(el, lang, value) -> { focusEnd() } ; the cursor lands in the middle of the JS document */
export function run(mount) {
  const eds = LANGS.map((l) => mount(document.getElementById(l), l, fill(S[l])))
  const mid = fill(S.js).indexOf('\n', fill(S.js).length / 2) + 1
  window.focusMiddle = () => eds[2].focusAt(mid)
  window.value = () => eds[2].value()
  requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => { window.readyAt = performance.now() }; c.port2.postMessage(0) })
}
