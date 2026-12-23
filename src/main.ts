import './app.css'
import { mount } from '#shell'
import { afterPaint, mark, watchSlowInteractions } from './core/perf'
import type { Dot } from './core/dot'
import { randomName } from './core/name'
import { loadDot } from './core/store'

let dot: Dot | null = null
let notice = ''
try {
  dot = await loadDot()
} catch {
  notice = 'This link is damaged, so here is a new dot'
}

mount(document.getElementById('app')!, dot ?? { title: randomName(), html: '', css: '', js: '' }, notice)
mark('editors-mounted')
afterPaint(() => mark('editors-ready'))
watchSlowInteractions()
