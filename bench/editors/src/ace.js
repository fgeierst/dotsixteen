import { run } from './common.js'
import ace from 'ace-builds/src-noconflict/ace'
import 'ace-builds/src-noconflict/mode-html'
import 'ace-builds/src-noconflict/mode-css'
import 'ace-builds/src-noconflict/mode-javascript'
import 'ace-builds/src-noconflict/theme-github'
run((el, l, v) => {
  const d = document.createElement('div'); d.style.cssText = 'height:100%'; el.append(d)
  // useWorker:false = no linting, like every other candidate here
  const e = ace.edit(d, { mode: `ace/mode/${l === 'js' ? 'javascript' : l}`, theme: 'ace/theme/github', useWorker: false, value: v })
  return { focusAt: (i) => { const p = e.session.doc.indexToPosition(i); e.focus(); e.selection.clearSelection(); e.moveCursorToPosition(p); e.renderer.scrollCursorIntoView(p) }, value: () => e.getValue() }
})
