import { run } from './common.js'
import { EditorView, keymap, lineNumbers, drawSelection } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { syntaxHighlighting, defaultHighlightStyle, indentOnInput, bracketMatching } from '@codemirror/language'
import { closeBrackets } from '@codemirror/autocomplete'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { javascript } from '@codemirror/lang-javascript'
const lang = { html, css, js: javascript }
run((parent, l, doc) => {
  const v = new EditorView({ parent, doc, extensions: [lineNumbers(), history(), drawSelection(), indentOnInput(), bracketMatching(), closeBrackets(), syntaxHighlighting(defaultHighlightStyle), keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]), lang[l]()] })
  return { focusAt: (i) => { v.focus(); v.dispatch({ selection: { anchor: i }, scrollIntoView: true }) }, value: () => v.state.doc.toString() }
})
