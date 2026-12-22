// MicroLighter as published, on an editable block; it highlights again on every input.
import { run } from './common.js'
import { highlightAll } from 'microlighter'
import 'microlighter/themes/github.css'
document.body.dataset.syntaxTheme = 'github'
run((el, l, v) => {
  const pre = document.createElement('pre'), code = document.createElement('code')
  code.className = `language-${l === 'js' ? 'javascript' : l}`; code.contentEditable = 'plaintext-only'; code.textContent = v
  pre.append(code); el.append(pre)
  code.addEventListener('input', () => highlightAll())
  if (l === 'js') highlightAll()
  return { focusAt: (i) => { code.focus(); getSelection().collapse(code.firstChild, i) }, value: () => code.textContent }
})
