// Lean Monaco: core editor + tokenizers only, no TS/CSS/HTML language services.
import { run } from './common.js'
import * as monaco from 'monaco-editor/editor/editor.api.js'
import 'monaco-editor/languages/definitions/javascript/register.js'
import 'monaco-editor/languages/definitions/css/register.js'
import 'monaco-editor/languages/definitions/html/register.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
run((el, l, value) => {
  const e = monaco.editor.create(el, { value, language: l === 'js' ? 'javascript' : l, minimap: { enabled: false } })
  return { focusAt: (i) => { e.focus(); const p = e.getModel().getPositionAt(i); e.setPosition(p); e.revealPosition(p) }, value: () => e.getValue() }
})
