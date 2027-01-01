import type { patch } from './patch'

/** To the dot: what to change in the running page. `html`: the source before and after. */
export type Change = { css?: string; html?: [old: string, now: string] }

/**
 * Runs first inside the dot, and connects it to the app: applies edits without a reload, and reports what happens.
 * Like `patch`, it is sent there as its source text, so it must not use anything from outside itself.
 * `id`: of this run. `top`: how far down the page before it was scrolled. `files`: attached filenames to their local URLs.
 */
export function bridge(id: number, top: number, applyPatch: typeof patch, files?: Record<string, string>, nonce = '') {
  const script = document.currentScript!
  const style = script.previousElementSibling!
  script.remove()
  const tell = (message: unknown) => parent.postMessage(message, '*')
  const tokenRe = files && nonce ? new RegExp(`__dotfile_${nonce}_(\\d+)__`, 'g') : null
  const fillTokens = (text: string) => (tokenRe ? text.replace(tokenRe, (all, n) => files!['#' + n] ?? all) : text)

  // The background, also when a script or an animation changes it. Looked up twice a second, so that what is
  // around the page cannot flash more often.
  let background: string
  const colorOf = (el: Element) => el && getComputedStyle(el).backgroundColor
  const tellBackground = () => {
    const page = colorOf(document.documentElement)
    const color = (page === 'rgba(0, 0, 0, 0)' && colorOf(document.body)) || page
    if (color && color !== background) tell({ background: (background = color) })
  }
  setInterval(tellBackground, 500)

  const tellPaint = () => requestAnimationFrame(() => setTimeout(() => {
    tellBackground()
    tell('painted')
  }))
  addEventListener('DOMContentLoaded', () => {
    // What came from elsewhere, so that the next run has its scripts at once: see libraries.ts. Modules name all that they import.
    const loaded = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    if (loaded[0]) tell({ loaded: [[...document.scripts].map((el) => [el.type, el.src, el.crossOrigin, el.integrity]), loaded.map((el) => [el.name, el.initiatorType])] })
    // Stays where it was, unless the dot goes somewhere itself.
    if (top && !scrollY) scrollTo({ top, behavior: 'instant' })
    tellPaint()
  })
  addEventListener('scroll', () => tell({ scroll: scrollY }))
  // Whether something in the page has the focus, and shows it: then the app draws no ring around the result.
  // Later, because between two elements the focus is on none for a moment.
  const tellFocus = () => setTimeout(() => tell({ inner: !!document.activeElement && document.activeElement !== document.body }))
  addEventListener('focusin', tellFocus)
  addEventListener('focusout', tellFocus)
  addEventListener('message', (e: MessageEvent<Change>) => {
    if (e.source !== parent || !e.data || typeof e.data !== 'object') return
    e.stopImmediatePropagation()
    const { css, html } = e.data
    if (css != null) style.textContent = fillTokens(css)
    if (html) try {
      const [old, now] = html.map((source) => new DOMParser().parseFromString(fillTokens(source), 'text/html').body)
      applyPatch(document.body, old, now)
    } catch {
      tell('stale')
    }
    tellPaint()
  })
  // The dot leaves its page: a link was clicked. By id, because the message has no source by then.
  addEventListener('pagehide', () => tell({ gone: id }))

  // Not that a ResizeObserver was late, which harms nothing.
  const tellError = (message: string, error?: Error, at = '') => /^Resize/.test(message) || tell({ error: [message, error?.stack + at] })
  addEventListener('error', (e) => tellError(e.message, e.error, '#' + [e.filename, e.lineno, e.colno].join(':')))
  addEventListener('unhandledrejection', (e) => tellError('' + e.reason, e.reason))
  // Vue and others catch the errors of the code that they call, and only log them.
  const log = console.error
  console.error = (...parts) => {
    log(...parts)
    parts.map((part) => part?.stack && tellError('' + part, part))
  }

  // Links to a place in the dot, and forms without an address, stay in it: relative addresses are those of
  // the app, which would open inside the result. Not with <base>, because that breaks `//cdn.example`.
  addEventListener('click', (e) => {
    const link = (e.composedPath() as Element[]).find((el) => el.matches?.('a,area'))
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || !link?.matches(':is([href=""],[href^="#"]):not([target=_blank])')) return
    e.preventDefault()
    location.replace('about:srcdoc' + (link.getAttribute('href') || '#'))
  })
  addEventListener('submit', (e) => {
    const goal = ['action', 'method', 'target'].map((name) => e.submitter?.getAttribute('form' + name) ?? (e.target as Element).getAttribute(name))
    if (/^(#[^,]*)?,(?!dialog)[^,]*,(?!_blank)/i.test('' + goal)) e.preventDefault()
  })

  // What loops.ts calls in every loop. Stops those that hog one task for longer than a second: they may freeze the editor too.
  // The clock restarts whenever a loop lets other tasks run.
  let calls = 0
  let since = 0
  Object.assign(self, { __loop() {
    if (calls++ % 16) return
    const now = performance.now()
    if (!since) {
      since = now
      setTimeout(() => (since = 0))
    } else if (now - since > 1000) {
      const error = Error('Stopped a loop that ran too long')
      tellError(error.message, error)
      throw error
    }
  } })
}
