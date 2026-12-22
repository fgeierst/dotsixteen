import './app.css'
import { mount } from '#shell'
import { afterPaint, mark, watchSlowInteractions } from './core/perf'
import type { Pen } from './core/pen'
import { randomName } from './core/name'
import { loadPen } from './core/store'

let pen: Pen | null = null
let notice = ''
try {
  pen = await loadPen()
} catch {
  notice = 'This link is damaged, so here is a new pen'
}

mount(document.getElementById('app')!, pen ?? { title: randomName(), html: '', css: '', js: '' }, notice)
mark('editors-mounted')
afterPaint(() => mark('editors-ready'))
watchSlowInteractions()
