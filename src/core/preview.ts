// Dots are untrusted code (anyone can send a link), so they run in a sandboxed,
// opaque-origin iframe: no access to our DOM, storage or cookies.
import { GUARD } from './guard.ts'
import type { Dot } from './dot'
import { isModule } from './module'
import { patch } from './patch'
import { mark } from './perf'

const SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups'
/** Show a slow dot anyway after this long, e.g. when it waits for a CDN. */
const SWAP_TIMEOUT = 1000

/** Loops that hog one task for longer than this are stopped: they may freeze the editor as well. */
const LOOP_LIMIT = 1000

// Runs first inside the dot: applies edits without a reload, reports each paint,
// tells when the dot leaves its page (a link was clicked; by id, because the message has no
// source by then), and defines the loop guard. Its clock restarts whenever a loop lets other tasks run.
// Links to a place in the dot, and forms without an address, stay in it: relative addresses are those of
// the app, which would open inside the result. Not with <base>, because that breaks `//cdn.example`.
const BRIDGE = `(id=>{const patch=${patch},m=document.currentScript,s=m.previousElementSibling,p=()=>requestAnimationFrame(()=>setTimeout(()=>parent.postMessage('painted','*')));m.remove();
addEventListener('message',e=>{const d=e.data;if(e.source!==parent)return;e.stopImmediatePropagation();
if(d.css!=null)s.textContent=d.css;
if(d.html)try{const [o,n]=d.html.map(h=>new DOMParser().parseFromString(h,'text/html').body);patch(document.body,o,n)}catch{parent.postMessage('stale','*')}
p()});
addEventListener('click',e=>{const a=e.composedPath().find(n=>n.matches?.('a,area'));if(!(e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey)&&a?.matches(':is([href=""],[href^="#"]):not([target=_blank])')){e.preventDefault();location.replace('about:srcdoc'+(a.getAttribute('href')||'#'))}});
addEventListener('submit',e=>{if(/^(#[^,]*)?,(?!dialog)[^,]*,(?!_blank)/i.test(['action','method','target'].map(n=>e.submitter?.getAttribute('form'+n)??e.target.getAttribute(n))))e.preventDefault()});
addEventListener('DOMContentLoaded',p);addEventListener('pagehide',()=>parent.postMessage({gone:id},'*'));
let n=0,t=0;self.${GUARD}=()=>{if(n++%16)return;const now=performance.now();if(!t){t=now;setTimeout(()=>t=0)}else if(now-t>${LOOP_LIMIT}){parent.postMessage('loop','*');throw new Error('Loop stopped after ${LOOP_LIMIT} ms')}}})`

/** A page that waits to become the next result: writing into it is much faster than a new iframe. */
const SPARE = `<script>addEventListener('message',e=>{if(e.source===parent){document.open();document.write(e.data);document.close()}});parent.postMessage('ready','*')</script>`

/** The script comes last in the body, wherever half-typed HTML puts that. */
const buildBody = (html: string, script = '', type = '') => `<body>${html}\n<script${type}>${script}</script></body>`

export function buildDocument({ title, html, css, js }: Dot, id: number): string {
  const style = css.replace(/<\/(style)/gi, '<\\/$1')
  const script = js.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '\\x3C!--') // `\\!` is an error in /…/u.
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</title><style>${style}</style><script>${BRIDGE}(${id})</script></head>${buildBody(html, script, isModule(js) ? ' type="module"' : '')}</html>`
}

/** `id` is when it began to load. */
type Frame = { id: number; el: HTMLIFrameElement; css: string; html: string }

export function createPreview(host: HTMLElement, onLoopStopped: () => void, onStale: () => void) {
  let live: Frame | null = null
  let next: Frame | null = null
  let spareWanted = false
  let timer = 0
  let spare: { el: HTMLIFrameElement; ready: boolean } | null = null
  let started = 0
  /** Pages that their dot has left. */
  const gone = new Set<number>()
  let runTime = Infinity
  let patching = false

  const createFrame = (srcdoc: string) => {
    const el = document.createElement('iframe')
    el.title = 'Result'
    el.setAttribute('sandbox', SANDBOX)
    el.allow = 'clipboard-write' // Copy buttons. Only while the result has the focus.
    // Until shown it must not take focus away from the editor.
    el.inert = true
    el.srcdoc = srcdoc
    host.prepend(el)
    return el
  }
  const prepare = () => {
    spare ??= { el: createFrame(SPARE), ready: false }
  }

  // Double buffering: the new dot loads underneath and replaces the old one
  // when it has painted, so an edit never flashes white.
  const swap = () => {
    if (!next) return
    clearTimeout(timer)
    const focused = live && document.activeElement === live.el
    live?.el.remove()
    live = next
    next = null
    live.el.inert = false
    if (focused) live.el.focus() // Else a keyboard user is thrown back to the top of the page.
    runTime = performance.now() - started
    mark('preview-painted')
    if (spareWanted) setTimeout(prepare, 100)
  }

  const onMessage = (e: MessageEvent) => {
    if (e.data === 'loop' && (e.source === next?.el.contentWindow || e.source === live?.el.contentWindow)) onLoopStopped()
    if (e.data === 'ready' && spare && e.source === spare.el.contentWindow) spare.ready = true
    gone.add(e.data?.gone)
    if (e.data === 'stale' && patching && e.source === live?.el.contentWindow) {
      patching = false
      onStale()
    }
    if (e.data !== 'painted') return
    if (e.source === next?.el.contentWindow) swap()
    else if (e.source === live?.el.contentWindow) mark('patch-painted')
  }
  addEventListener('message', onMessage)

  // An iframe does not match :focus while its page has the focus.
  const showFocus = () => host.toggleAttribute('data-focused', document.activeElement === live?.el)
  for (const event of ['blur', 'focus', 'focusin']) addEventListener(event, showFocus)

  // Some browsers let a page take the focus although its iframe is inert. Give it back.
  addEventListener('focusout', ({ target }) =>
    setTimeout(() => {
      if (document.activeElement?.matches('iframe[inert]')) (target as HTMLElement).focus({ preventScroll: true })
    }),
  )

  return {
    /** An edit has begun: have a page ready for when it runs. */
    prepare() {
      spareWanted = true
      prepare()
    },
    /** How long the last run took to show. */
    runTime: () => runTime,
    render(dot: Dot) {
      clearTimeout(timer)
      next?.el.remove()
      started = performance.now()
      const page = buildDocument(dot, started)
      let el: HTMLIFrameElement
      if (spare?.ready) {
        el = spare.el
        spare = null
        el.contentWindow!.postMessage(page, '*')
      } else el = createFrame(page)
      next = { id: started, el, css: dot.css, html: dot.html }
      timer = window.setTimeout(swap, SWAP_TIMEOUT)
    },
    /** Fast path: changes the running page, keeping its state. False if a render is needed. */
    update(css: string, html?: string): boolean {
      // Another page would not apply the edit, and must not get to see it.
      if (!live || gone.has(live.id)) return false
      const message: { css?: string; html?: [string, string] } = {}
      if (live.css !== css) live.css = message.css = css
      if (html !== undefined && live.html !== html) {
        message.html = [buildBody(live.html), buildBody(html)]
        live.html = html
        patching = true
      }
      live.el.contentWindow?.postMessage(message, '*')
      return !next
    },
  }
}
