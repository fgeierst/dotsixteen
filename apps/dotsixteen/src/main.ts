import '@dotsixteen/dot/editor/editor.css'
import './app.css'
import './core/notify'
import { mount } from './solid'
import { afterPaint, mark, watchSlowInteractions } from '@dotsixteen/dot/perf'
import type { Dot } from '@dotsixteen/dot/dot'
import { openChannel, VIEW } from './core/mirror'
import { randomName } from './core/name'
import { createPreview } from '@dotsixteen/dot/preview'
import { isKnown, loadDot } from './core/store'
import { tintAsApp, tintAsDot } from './core/tint'

const app = document.getElementById('app')!
const view = new URLSearchParams(location.hash.slice(1)).get(VIEW)

if (view) (await import('./core/follow')).follow(app, view, { openChannel, createPreview: (host, onStale) => createPreview(host, onStale, { onBackground: tintAsDot }), param: VIEW })
else await edit()

async function edit() {
  let dot: Dot | null = null
  let notice = ''
  try {
    dot = await loadDot()
  } catch {
    notice = 'This link is damaged, so here is a new dot'
  }

  mount(app, dot ?? { title: randomName(), html: '', css: '', js: '', md: '' }, !!dot && !isKnown(), notice)
  mark('editors-mounted')
  afterPaint(() => {
    mark('editors-ready')
    tintAsApp()
  })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', tintAsApp)
  watchSlowInteractions()
}
