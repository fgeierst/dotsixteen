import { run } from './common.js'
run((el, _l, v) => {
  const t = document.createElement('textarea'); t.value = v; t.spellcheck = false; el.append(t)
  return { focusAt: (i) => { t.focus(); t.setSelectionRange(i, i) }, value: () => t.value }
})
