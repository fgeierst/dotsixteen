import { run } from './common.js'
import { createEditor } from 'prism-code-editor'
import { setSelection } from 'prism-code-editor/utils'
import { defaultKeymap, editorCommands, editHistory } from 'prism-code-editor/commands'
import 'prism-code-editor/prism/languages/markup'
import 'prism-code-editor/prism/languages/css'
import 'prism-code-editor/prism/languages/javascript'
import 'prism-code-editor/languages/html'
import 'prism-code-editor/languages/css'
import 'prism-code-editor/languages/clike'
import 'prism-code-editor/layout.css'
import 'prism-code-editor/themes/github-dark.css'
run((el, l, v) => {
  const e = createEditor(el, { language: l, value: v, lineNumbers: true }, editorCommands(defaultKeymap), editHistory())
  return { focusAt: (i) => { e.textarea.focus(); setSelection(e, i) }, value: () => e.value }
})
