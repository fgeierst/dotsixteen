// Dots are untrusted code (anyone can send a link), so they run in a sandboxed,
// opaque-origin iframe: no access to our DOM, storage or cookies.
import { GUARD } from './guard.ts'
import type { Dot } from './dot'
import { mark } from './perf'

const SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups'
/** Show a slow dot anyway after this long, e.g. when it waits for a CDN. */
const SWAP_TIMEOUT = 1000

/** Loops that hog one task for longer than this are stopped: they may freeze the editor as well. */
const LOOP_LIMIT = 1000

// Runs first inside the dot: applies CSS without a reload, reports the first paint,
// and defines the loop guard. Its clock restarts whenever a loop lets other tasks run.
const BRIDGE = `(()=>{const m=document.currentScript,s=m.previousElementSibling,p=()=>requestAnimationFrame(()=>setTimeout(()=>parent.postMessage('painted','*')));m.remove();
addEventListener('message',e=>{if(e.source===parent&&typeof e.data.css=='string'){s.textContent=e.data.css;p()}});
addEventListener('DOMContentLoaded',p);
let n=0,t=0;self.${GUARD}=()=>{if(n++%16)return;const now=performance.now();if(!t){t=now;setTimeout(()=>t=0)}else if(now-t>${LOOP_LIMIT}){parent.postMessage('loop','*');throw new Error('Loop stopped after ${LOOP_LIMIT} ms')}}})()`

export function buildDocument({ title, html, css, js }: Dot): string {
  const style = css.replace(/<\/(style)/gi, '<\\/$1')
  const script = js.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '<\\!--')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</title><style>${style}</style><script>${BRIDGE}</script></head><body>${html}\n<script>${script}</script></body></html>`
}

type Frame = { el: HTMLIFrameElement; css: string }

export function createPreview(host: HTMLElement, onLoopStopped: () => void) {
  let live: Frame | null = null
  let next: Frame | null = null
  let timer = 0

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
    mark('preview-painted')
  }

  const onMessage = (e: MessageEvent) => {
    if (e.data === 'loop' && (e.source === next?.el.contentWindow || e.source === live?.el.contentWindow)) onLoopStopped()
    if (e.data !== 'painted') return
    if (e.source === next?.el.contentWindow) swap()
    else if (e.source === live?.el.contentWindow) mark('css-painted')
  }
  addEventListener('message', onMessage)

  const sendCss = (frame: Frame | null, css: string) => {
    if (!frame || frame.css === css) return
    frame.css = css
    frame.el.contentWindow?.postMessage({ css }, '*')
  }

  return {
    render(dot: Dot) {
      clearTimeout(timer)
      next?.el.remove()
      const el = document.createElement('iframe')
      el.title = 'Result'
      el.setAttribute('sandbox', SANDBOX)
      // Until shown it must not take focus away from the editor.
      el.inert = true
      el.srcdoc = buildDocument(dot)
      next = { el, css: dot.css }
      host.prepend(el)
      timer = window.setTimeout(swap, SWAP_TIMEOUT)
    },
    /** Fast path: restyle in place, keeping the dot's state. False if a render is needed. */
    restyle(css: string): boolean {
      if (next || !live) return false
      sendCss(live, css)
      return true
    },
  }
}
