import '@dotsixteen/dot/tokens.css'
import '@dotsixteen/dot/editor/editor.css'
import './app.css'
import './core/notify'
import { mount } from './app'
import { afterPaint, mark } from '@dotsixteen/dot/perf'
import type { Dot } from '@dotsixteen/dot/dot'
import { VIEW } from './core/mirror'
import { randomName } from './core/name'
import { isKnown, isPublishedLink, loadDot, resumeDot } from './core/store'
import { tintAsApp } from './core/tint'

const app = document.getElementById('app')!
const params = new URLSearchParams(location.hash.slice(1))
const view = params.get(VIEW)

// Not awaited here: what loads later imports from this file, so it would wait for this, and this for it.
if (view) void import('./core/follow').then((m) => m.follow(app, view))
else void edit()

async function edit() {
  let dot: Dot | null = null
  let notice = ''
  /** What came of signing in: nothing, or what went wrong. */
  let signedIn: string | undefined
  if (params.has('state') && (params.has('code') || params.has('error'))) {
    const { finishLogin } = await import('./core/account')
    const login = await finishLogin(params)
    signedIn = login.problem
    resumeDot(login.id, login.link)
  }
  if (isPublishedLink()) app.textContent = 'Loading…'
  try {
    dot = await loadDot()
  } catch {
    notice = isPublishedLink() ? 'This dot cannot be loaded now, so here is a new one' : 'This link is damaged, so here is a new dot'
  }

  app.textContent = ''
  mount(app, dot ?? { title: randomName(), html: '', css: '', js: '', md: '' }, !!dot && !isKnown(), notice, signedIn)
  mark('editors-mounted')
  afterPaint(() => {
    mark('editors-ready')
    tintAsApp()
  })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', tintAsApp)
}
