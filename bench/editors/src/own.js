// The editor this app ships: src/editor
import { run } from './common.js'
import { createEditor } from '../../../packages/dot/src/editor/editor.ts'
run((host, language, value) => {
  const area = createEditor(host, { language, value, label: language, onInput() {} })
  return { focusAt: (i) => { area.focus(); area.setSelectionRange(i, i) }, value: () => area.value }
})
