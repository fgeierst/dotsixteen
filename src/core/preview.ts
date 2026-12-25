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
// source by then), reports errors (but not that a ResizeObserver was late, which harms nothing),
// and defines the loop guard. Its clock restarts whenever a loop lets other tasks run.
// `check` comes in a script element, because a page may allow those and forbid eval.
// Links to a place in the dot, and forms without an address, stay in it: relative addresses are those of
// the app, which would open inside the result. Not with <base>, because that breaks `//cdn.example`.
const BRIDGE = `(id=>{const patch=${patch},m=document.currentScript,s=m.previousElementSibling,p=()=>requestAnimationFrame(()=>setTimeout(()=>parent.postMessage('painted','*')));m.remove();
addEventListener('message',e=>{const d=e.data;if(e.source!==parent)return;e.stopImmediatePropagation();
if(d.check){const [k,c]=d.check,q=document.createElement('script'),z=(...a)=>parent.postMessage({checked:[k,...a]},'*');delete self.__check;q.textContent='self.__check=async()=>{'+c+'\\n}';document.head.append(q);q.remove();return void(async()=>z(await self.__check()))().catch(e=>z(0,''+e))}
if(d.css!=null)s.textContent=d.css;
if(d.html)try{const [o,n]=d.html.map(h=>new DOMParser().parseFromString(h,'text/html').body);patch(document.body,o,n)}catch{parent.postMessage('stale','*')}
p()});
const r=(m,e,at='')=>/^Resize/.test(m)||parent.postMessage({error:[m,e?.stack+at]},'*');
addEventListener('error',e=>r(e.message,e.error,'#'+[e.filename,e.lineno,e.colno].join(':')));addEventListener('unhandledrejection',e=>r(''+e.reason,e.reason));
addEventListener('click',e=>{const a=e.composedPath().find(n=>n.matches?.('a,area'));if(!(e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey)&&a?.matches(':is([href=""],[href^="#"]):not([target=_blank])')){e.preventDefault();location.replace('about:srcdoc'+(a.getAttribute('href')||'#'))}});
addEventListener('submit',e=>{if(/^(#[^,]*)?,(?!dialog)[^,]*,(?!_blank)/i.test(['action','method','target'].map(n=>e.submitter?.getAttribute('form'+n)??e.target.getAttribute(n))))e.preventDefault()});
addEventListener('DOMContentLoaded',p);addEventListener('pagehide',()=>parent.postMessage({gone:id},'*'));
let n=0,t=0;self.${GUARD}=()=>{if(n++%16)return;const now=performance.now();if(!t){t=now;setTimeout(()=>t=0)}else if(now-t>${LOOP_LIMIT}){const e=Error('Stopped a loop that ran too long');r(e.message,e);throw e}}})`

/** A page that waits to become the next result: writing into it is much faster than a new iframe. */
const SPARE = `<script>addEventListener('message',e=>{if(e.source===parent){document.open();document.write(e.data);document.close()}});parent.postMessage('ready','*')</script>`

/** The script comes last in the body, wherever half-typed HTML puts that. */
const buildBody = (html: string, script = '', type = '') => `<body>${html}\n<script${type}>${script}</script></body>`

const escape = (text: string) => text.replace(/[&<"]/g, (c) => `&#${c.charCodeAt(0)};`)

export function buildDocument({ title, html, css, js }: Dot, id: number, lang = 'en', module = isModule(js)): string {
  const style = css.replace(/<\/(style)/gi, '<\\/$1')
  // Errors are found by the name, see errors.ts.
  const script = `//# sourceURL=dot.js\n${js}`.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '\\x3C!--') // `\\!` is an error in /…/u.
  return `<!doctype html><html lang="${escape(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title><style>${style}</style><script>${BRIDGE}(${id})</script></head>${buildBody(html, script, module ? ' type="module"' : '')}</html>`
}

/** `id` is when it began to load. For errors.ts: the JS as it was written, what runs, `page` if it was loaded and not written, and the first error, with where it happened. */
export type Frame = { id: number; el: HTMLIFrameElement; css: string; html: string; js: string; dot: Dot; page: string; error?: [message: string, stack: string] }

export type PreviewOptions = {
  /** The language that the dot is written in, for screen readers. */
  lang?: string
  /** What screen readers call the result. */
  frameTitle?: string
  /** The first error of each run. */
  onError?: (frame: Frame) => void
  /** Ends all listening. Taking out the host is up to whoever put it there. */
  signal?: AbortSignal
}

/** How long a check may take. */
const CHECK_TIMEOUT = 10_000

export function createPreview(host: HTMLElement, onStale: () => void, { lang, frameTitle = 'Result', onError, signal }: PreviewOptions = {}) {
  /** What has the focus where the host is, which may be a shadow root. */
  const focusedElement = () => (host.getRootNode() as Document | ShadowRoot).activeElement
  const checks = new Map<number, PromiseWithResolvers<unknown>>()
  let lastCheck = 0
  const endChecks = (reason: string) => {
    checks.forEach((c) => c.reject(new Error(reason)))
    checks.clear()
  }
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
    el.title = frameTitle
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
    const focused = live && focusedElement() === live.el
    endChecks('The dot has run again')
    live?.el.remove()
    live = next
    next = null
    live.el.inert = false
    if (focused) live.el.focus() // Else a keyboard user is thrown back to the top of the page.
    runTime = performance.now() - started
    mark('preview-painted')
    if (spareWanted) setTimeout(() => signal?.aborted || prepare(), 100)
  }

  const onMessage = (e: MessageEvent) => {
    const from = [next, live].find((f) => f?.el.contentWindow === e.source)
    if (from && e.data?.error && !from.error) {
      from.error = e.data.error
      onError?.(from)
    }
    if (from && from === live && Array.isArray(e.data?.checked)) {
      const [id, value, error] = e.data.checked
      checks.get(id)?.[error ? 'reject' : 'resolve'](error ? new Error(String(error)) : value)
      checks.delete(id)
    }
    if (e.data === 'ready' && spare && e.source === spare.el.contentWindow) spare.ready = true
    gone.add(e.data?.gone)
    if (e.data === 'stale' && patching && from && from === live) {
      patching = false
      onStale()
    }
    if (e.data !== 'painted') return
    if (from && from === next) swap()
    else if (from) mark('patch-painted')
  }
  addEventListener('message', onMessage, { signal })

  // An iframe does not match :focus while its page has the focus.
  const showFocus = () => host.toggleAttribute('data-focused', !!live && focusedElement() === live.el)
  for (const event of ['blur', 'focus', 'focusin']) addEventListener(event, showFocus, { signal })

  // Some browsers let a page take the focus although its iframe is inert. Give it back.
  addEventListener('focusout', (e) => {
    const [from] = e.composedPath() // Inside a shadow root, `target` is only its host.
    setTimeout(() => {
      if (focusedElement()?.matches('iframe[inert]')) (from as HTMLElement).focus({ preventScroll: true })
    })
  }, { signal })
  signal?.addEventListener('abort', () => {
    clearTimeout(timer)
    spareWanted = false
    endChecks('The dot was removed')
  })

  return {
    /** An edit has begun: have a page ready for when it runs. */
    prepare() {
      spareWanted = true
      prepare()
    },
    /** What is shown. */
    live: () => live,
    /** How long the last run took to show. */
    runTime: () => runTime,
    /** Whether a newer page is on its way. */
    isLoading: () => !!next,
    /** Runs code in the page that is shown. */
    check(code: string): Promise<unknown> {
      const page = live?.el.contentWindow
      if (!page || gone.has(live!.id)) return Promise.reject(new Error('The dot is not running'))
      const id = ++lastCheck
      const check = Promise.withResolvers<unknown>()
      checks.set(id, check)
      const late = setTimeout(() => check.reject(new Error('The check took too long')), CHECK_TIMEOUT)
      page.postMessage({ check: [id, code] }, '*')
      return check.promise.finally(() => {
        clearTimeout(late)
        checks.delete(id)
      })
    },
    render(dot: Dot, js = dot.js, module?: boolean) {
      clearTimeout(timer)
      next?.el.remove()
      started = performance.now()
      const page = buildDocument(dot, started, lang, module)
      const waiting = spare?.ready && spare.el
      if (waiting) {
        spare = null
        waiting.contentWindow!.postMessage(page, '*')
      }
      next = { id: started, el: waiting || createFrame(page), css: dot.css, html: dot.html, js, dot, page: waiting ? '' : page }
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
