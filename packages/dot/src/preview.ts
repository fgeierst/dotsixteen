// Dots are untrusted code (anyone can send a link), so they run in a sandboxed,
// opaque-origin iframe: no access to our DOM, storage or cookies.
import { bridge, type Change } from './bridge'
import type { Attachment, Dot } from './dot'
import { isModule } from './module'
import { patch } from './patch'
import { afterPaint, mark } from './perf'

type Rewriter = typeof import('./files-runtime')
let rewriter: Rewriter | undefined
let rewriterPromise: Promise<Rewriter> | undefined
const loadRewriter = () => (rewriterPromise ??= import('./files-runtime').then((m) => (rewriter = m)))

const SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups'
/** Show a slow dot anyway after this long, e.g. when it waits for a CDN. */
const SWAP_TIMEOUT = 1000

/**
 * A page that waits to become the next result: writing into it is much faster than a new iframe.
 * When `e.data` is `{ page, files, nonce }`, it mints `blob:null/...#<name>` URLs inside the opaque iframe (avoiding
 * cross-origin Blob URL partitioning) and fills per-render nonce placeholders before `document.write()`.
 */
const SPARE = `<script>addEventListener('message',e=>{if(e.source!==parent)return;let html=e.data;if(html&&typeof html==='object'&&Array.isArray(html.files)&&typeof html.page==='string'){const map={},n=String(html.nonce||'');html.files.forEach((f,i)=>{const u=URL.createObjectURL(new Blob([f.data],{type:f.type}))+'#'+encodeURIComponent(f.name);map[f.name]=map['#'+i]=u});html=html.page.replace(new RegExp('__dotfile_'+n+'_(\\\\d+)__','g'),(a,i)=>map['#'+i]??a).replace('__DOTFILES_'+n+'__',()=>JSON.stringify(map).replace(/</g,'\\\\u003c'))}document.open();document.write(html);document.close()});parent.postMessage('ready','*')</script>`

/** The script, when there is one, comes last in the body. No closing tags after it, so an unclosed raw-text element such as `<textarea>` does not show `</body></html>` inside itself. */
const buildBody = (html: string, script = '') => `<body>${html}${script ? `\n${script}` : ''}`

/** The language that the dot gives itself. The page around it has one already, so the browser would ignore it. */
const langOf = (html: string) => /<html(?=\s)(?:"[^"]*"|'[^']*'|[^>"'])*?\slang\s*=\s*["']?([\w-]+)/i.exec(html.replace(/<!--[^]*?-->/g, ''))?.[1]

const tokenMap = (files: readonly Attachment[] | undefined, nonce: string) => new Map((files ?? []).map((f, i) => [f.name, `__dotfile_${nonce}_${i}__`]))

/** `tokens`: when true, uses per-render nonce placeholders that `SPARE` swaps for `blob:null/...` URLs. Otherwise inlines `data:` URLs. */
export function buildDocument({ title, html, css, js, files }: Dot, id: number, top = 0, lang = 'en', before = '', tokens = false, nonce = ''): string {
  const hasFiles = !!(files?.length && rewriter)
  const map = hasFiles ? (tokens ? tokenMap(files, nonce) : rewriter!.dataUrlMap(files)) : undefined
  const bodyHtml = map ? rewriter!.rewriteHtml(html, map) : html
  const style = (map ? rewriter!.rewriteCss(css, map) : css).replace(/<\/(style)/gi, '<\\/$1')
  let script = ''
  if (js.trim()) {
    // Errors are found by the name, see fault.ts.
    const code = `//# sourceURL=dot.js\n${js}`.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '\\x3C!--') // `\\!` is an error in /…/u.
    script = `<script${isModule(js) ? ' type="module"' : ''}>${code}</script>`
  }
  const filesJson = !hasFiles
    ? ''
    : tokens
      ? `__DOTFILES_${nonce}__`
      : JSON.stringify(Object.fromEntries([...map!, ...files!.map((f, i) => [`#${i}`, map!.get(f.name)!])])).replace(/</g, '\\u003c')
  const init = filesJson ? `const __f=${filesJson};(${rewriter!.fileShim})(__f);(${bridge})(${id},${top},${patch},__f,${JSON.stringify(nonce)})` : `(${bridge})(${id},${top},${patch})`
  return `<!doctype html><html lang="${langOf(html) ?? lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</title><style>${style}</style><script>${before}${init}</script></head>${buildBody(bodyHtml, script)}`
}

/** `id` is when it began to load. For errors.ts: the JS as it was written, what runs, `page` if it was loaded and not written, the links for the libraries that it loaded, how far down it is scrolled, whether something in it has the focus, its background, and the first error, with where it happened. */
export type Frame = { id: number; el: HTMLIFrameElement; css: string; html: string; js: string; dot: Dot; page: string; scroll: number; nonce?: string; inner?: boolean; preloads?: string; background?: string; error?: [message: string, stack: string] }

export type PreviewOptions = {
  /** The language that the dot is written in, for screen readers, unless its own <html> has one. A language tag, which is not checked here. */
  lang?: string
  /** What screen readers call the result. */
  frameTitle?: string
  /** Code that runs first in each dot. */
  before?: string
  /** The first error of each run. */
  onError?: (frame: Frame) => void
  /** The background of the page that is shown, now and whenever it changes. It comes from the dot, so it can be anything. */
  onBackground?: (color?: string) => void
  /** Ends all listening. Whoever put the host into the page takes it out: what is still due does nothing then. */
  signal?: AbortSignal
}

export function createPreview(host: HTMLElement, onStale: () => void, { lang, frameTitle = 'Result', before, onError, onBackground, signal }: PreviewOptions = {}) {
  /** The page, or a shadow root: only there is it known what in it has the focus. */
  const root = host.getRootNode() as Document | ShadowRoot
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
    spare ??= { el: createFrame((live?.preloads ?? '') + SPARE), ready: false }
  }

  // Double buffering: the new dot loads underneath and replaces the old one
  // when it has painted, so an edit never flashes white.
  const swap = () => {
    if (!next) return
    clearTimeout(timer)
    const focused = live && root.activeElement === live.el
    live?.el.remove()
    live = next
    next = null
    live.el.inert = false
    onBackground?.(live.background)
    if (focused) live.el.focus() // Else a keyboard user is thrown back to the top of the page.
    runTime = performance.now() - started
    mark('preview-painted')
    if (spareWanted) setTimeout(prepare, 100)
  }

  const onMessage = ({ data, source }: MessageEvent) => {
    if (data === 'ready' && spare && source === spare.el.contentWindow) spare.ready = true
    gone.add(data?.gone)
    const from = [next, live].find((f) => f?.el.contentWindow === source)
    if (!from) return
    if (data?.error && !from.error) {
      from.error = data.error
      onError?.(from)
    }
    if (data?.loaded) {
      const before = live
      void import('./libraries').then((m) => m.remember(from, data.loaded, before))
    }
    if (data?.scroll >= 0) from.scroll = +data.scroll
    if (typeof data?.inner === 'boolean') {
      from.inner = data.inner
      showFocus()
    }
    if (data?.background) {
      from.background = String(data.background)
      if (from === live) onBackground?.(from.background)
    }
    if (data === 'stale' && patching && from === live) {
      patching = false
      onStale()
    }
    if (data === 'painted') {
      if (from === next) swap()
      else mark('patch-painted')
    }
  }
  addEventListener('message', onMessage, { signal })

  // An iframe does not match :focus while its page has the focus. Not if an element in there has its own.
  const showFocus = () => host.toggleAttribute('data-focused', !!live && root.activeElement === live.el && !live.inner)
  for (const event of ['blur', 'focus', 'focusin']) addEventListener(event, showFocus, { signal })

  // Some browsers let a page take the focus although its iframe is inert. Give it back.
  root.addEventListener('focusout', ({ target }) =>
    setTimeout(() => {
      if (root.activeElement?.matches('iframe[inert]')) (target as HTMLElement).focus({ preventScroll: true })
    }), { signal })

  return {
    /** An edit has begun: have a page ready for when it runs. */
    prepare() {
      spareWanted = true
      afterPaint(prepare) // The edit shows first.
    },
    /** What is shown. */
    live: () => live,
    /** How long the last run took to show. */
    runTime: () => runTime,
    /** Whether a newer page is on its way. */
    isLoading: () => !!next,
    render(dot: Dot, js = dot.js) {
      if (dot.files?.length && !rewriter) {
        void loadRewriter().then(() => {
          if (!signal?.aborted) this.render(dot, js)
        })
        return
      }
      clearTimeout(timer)
      next?.el.remove()
      started = performance.now()
      const scroll = live?.scroll || 0
      const waiting = spare?.ready && spare.el
      const files = dot.files
      const nonce = files?.length ? crypto.randomUUID().replaceAll('-', '') : ''
      const page = buildDocument(dot, started, scroll, lang, before, !!(waiting && files?.length), nonce)
      if (waiting) {
        spare = null
        waiting.contentWindow!.postMessage(files?.length ? { page, files, nonce } : page, '*')
      }
      next = { id: started, el: waiting || createFrame(page), css: dot.css, html: dot.html, js, dot, page: waiting ? '' : page, scroll, nonce }
      timer = window.setTimeout(swap, SWAP_TIMEOUT)
    },
    /** Fast path: changes the running page, keeping its state. False if a render is needed. */
    update(css: string, html?: string): boolean {
      // Another page would not apply the edit, and must not get to see it.
      if (!live || gone.has(live.id)) return false
      // An edit only reaches the body.
      if (html !== undefined && langOf(live.html) !== langOf(html)) return false
      const map = live.dot.files?.length && rewriter && live.nonce ? tokenMap(live.dot.files, live.nonce) : undefined
      const message: Change = {}
      if (live.css !== css) {
        live.css = css
        message.css = map ? rewriter!.rewriteCss(css, map) : css
      }
      if (html !== undefined && live.html !== html) {
        const script = live.dot.js.trim() ? '<script></script>' : ''
        const oldHtml = map ? rewriter!.rewriteHtml(live.html, map) : live.html
        const nowHtml = map ? rewriter!.rewriteHtml(html, map) : html
        message.html = [buildBody(oldHtml, script), buildBody(nowHtml, script)]
        live.html = html
        patching = true
      }
      live.el.contentWindow?.postMessage(message, '*')
      return !next
    },
  }
}
