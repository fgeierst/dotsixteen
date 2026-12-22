import { run } from './common.js'
import { CodeJar } from 'codejar'
import Prism from 'prismjs/components/prism-core'
import 'prismjs/components/prism-markup'
import 'prismjs/components/prism-css'
import 'prismjs/components/prism-clike'
import 'prismjs/components/prism-javascript'
import 'prismjs/themes/prism.css'
Prism.manual = true
run((el, l, v) => {
  const d = document.createElement('div'); d.className = `jar language-${l === 'js' ? 'javascript' : l}`; el.append(d)
  const jar = CodeJar(d, (e) => Prism.highlightElement(e), { tab: '  ' })
  jar.updateCode(v)
  return { focusAt: (i) => { d.focus(); jar.restore({ start: i, end: i }) }, value: () => jar.toString() }
})
