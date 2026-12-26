// <dot-sixteen>: a dot on any page. What the page puts inside is the dot, and what shows without JavaScript:
//   <dot-sixteen label="Card"><pre data-lang="html">…</pre><pre data-lang="css">…</pre></dot-sixteen>
// Or it comes from a link: <dot-sixteen src="https://…/#dot=1…" view="result">
import { announce } from './announce'
import { run, startWorkerWith } from './background'
import { ANSWER, check } from './check'
import { decodeDot } from './codec'
import { FIELDS, LABELS, type Dot, type Field } from './dot'
import css from './dot-sixteen.css?inline'
import { createEditor } from './editor/editor'
import editorCss from './editor/editor.css?inline'
import { createHistory } from './editor/history'
import { find } from './fault'
import { parsing } from './parsing'
import type { Frame } from './preview'
import { createRunner, type Runner } from './runner'
import tokens from './tokens.css?inline'
import workerUrl from './worker.ts?worker&url'

startWorkerWith(() => {
  const url = new URL(workerUrl, import.meta.url)
  if (url.origin === location.origin) return new Worker(url, { type: 'module' })
  // Not from another origin. But a worker of this one may import from there.
  const blob = URL.createObjectURL(new Blob([`import ${JSON.stringify(url.href)}`], { type: 'text/javascript' }))
  const worker = new Worker(blob, { type: 'module' })
  worker.addEventListener('message', () => URL.revokeObjectURL(blob), { once: true })
  return worker
})

const sheets = [tokens, editorCss, css].map((text) => {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(text)
  return sheet
})

/** The languages that make up the page of a dot. */
const CODE = FIELDS.filter((f) => f !== 'md')
const EMPTY: Dot = { title: '', html: '', css: '', js: '', md: '' }
/** An error that is still there after this pause in typing is worth saying. */
const QUIET = 1000
/** A dot runs once it is this far from view, so that it is there before the reader is. */
const NEAR = '100%'

/** Whether inline scripts may run here. The dot inherits the content security policy of the page, and would stay blank. */
let allowed: boolean | undefined
const canRun = () => {
  if (allowed === undefined) {
    const probe = document.createElement('script')
    probe.textContent = 'document.currentScript.dataset.ran = ""'
    document.head.append(probe)
    allowed = 'ran' in probe.dataset
    probe.remove()
  }
  return allowed
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: (Node | string)[]) => {
  const el = document.createElement(tag)
  el.className = className
  el.append(...children)
  return el
}

export class DotSixteen extends HTMLElement {
  static observedAttributes = ['src', 'label', 'view']
  #root = this.attachShadow({ mode: 'open' })
  /** Nothing until it has been read, from inside the element or from the link. */
  #dot?: Dot
  #runner?: Runner
  /** Runs it, if it does not yet: far from view it waits. */
  #run?: () => void
  /** Adds the editors, if they are to be seen and not there yet. */
  #showCode?: () => void
  /** Ends what runs now. */
  #running?: AbortController

  constructor() {
    super()
    this.#root.adoptedStyleSheets = [...sheets]
  }

  connectedCallback() {
    // Its content may still be on its way.
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => this.isConnected && void this.#start(), { once: true })
    else void this.#start()
  }
  disconnectedCallback() {
    this.#stop()
  }
  /** With moveBefore() it goes on running. */
  connectedMoveCallback() {}
  attributeChangedCallback(name: string, old: string | null, now: string | null) {
    if (old === now || !this.#running) return
    if (name === 'view') return this.#showCode?.()
    if (name === 'src') this.#dot = undefined
    void this.#start()
  }

  /** What it holds now. Set it, or a part of it, to start with something else. */
  get dot(): Dot {
    return { ...(this.#dot ?? EMPTY) }
  }
  set dot(dot: Partial<Dot>) {
    this.#dot = { ...EMPTY, ...dot }
    if (this.isConnected) void this.#start()
  }

  /**
   * Runs the body of an async function in the page of the dot, once it shows the last edit, and resolves with what that returns.
   * For feedback only: whoever writes the dot can also make it give any answer.
   */
  async check(code: string): Promise<unknown> {
    this.#run?.()
    if (!this.#runner) throw new Error('The dot is not running')
    return check(this.#runner, code, this.#running!.signal)
  }

  #stop() {
    this.#running?.abort()
    this.#running = this.#runner = this.#run = this.#showCode = undefined
    this.#root.replaceChildren()
  }

  async #read(): Promise<Dot> {
    const src = this.getAttribute('src')
    if (src) return decodeDot(new URLSearchParams(new URL(src, document.baseURI).hash.slice(1)).get('dot') ?? '')
    const dot = { ...EMPTY }
    for (const pre of this.querySelectorAll<HTMLElement>(':scope > [data-lang]')) {
      const field = pre.dataset.lang as Field
      if (FIELDS.includes(field)) dot[field] = pre.textContent
    }
    return dot
  }

  async #start() {
    this.#stop()
    const { signal } = (this.#running = new AbortController())
    if (!this.#dot) {
      const read = await this.#read().catch(() => undefined)
      if (signal.aborted) return
      // Its content stays, if the page has given it any.
      if (!read) return this.#root.replaceChildren(element('p', 'note', 'This link holds no dot'), document.createElement('slot'))
      this.#dot = read
    }
    const dot = this.#dot
    const label = this.getAttribute('label') || dot.title || 'Dot'
    const history = createHistory()
    const sheet = element('div', 'sheet')
    const result = element('div', 'result')
    const problem = element('p', 'problem')
    problem.hidden = true
    const hint = element('p', '', 'Press Escape, then Tab to leave the editor')
    hint.id = 'hint'
    hint.hidden = true
    const all = element('section', 'dot', hint, sheet, result, problem)
    all.ariaLabel = label
    all.lang = 'en' // What is said here. The dot has the language of the page.
    this.#root.replaceChildren(all)

    let speaking = 0
    let told = ''
    const showError = (frame?: Frame) => {
      clearTimeout(speaking)
      problem.hidden = !frame
      if (!frame) return
      const { field, short, line } = find(frame)
      const row = line && frame.js.slice(0, line.start).split('\n').length
      const words = (problem.textContent = `${LABELS[field]}${row ? ` line ${row}` : ''}: ${short}`)
      // Not in a dot that nobody has touched: the page did not ask for it.
      speaking = window.setTimeout(() => {
        if (told !== words && all.contains(this.#root.activeElement)) announce((told = words))
      }, QUIET)
    }
    signal.addEventListener('abort', () => clearTimeout(speaking))

    // Without any code, all three: something is to be written.
    const used = CODE.filter((f) => dot[f].trim())
    this.#showCode = () => {
      if (this.getAttribute('view') === 'result' || sheet.hasChildNodes()) return
      for (const field of used.length ? used : CODE) {
        const host = element('div', field)
        const name = element('p', 'language', LABELS[field])
        name.ariaHidden = 'true' // The editor has it in its name.
        sheet.append(element('div', `editor ${field}`, name, host))
        createEditor(host, {
          scroller: sheet,
          language: field,
          value: dot[field],
          label: `${LABELS[field]} code, ${label}`,
          describedBy: 'hint',
          history,
          signal,
          membersAt: (at) => run('membersAt', at),
          onInput: (value) => {
            if (dot[field] === value) return
            dot[field] = value
            this.#runner?.edited(field)
            this.dispatchEvent(new Event('change', { bubbles: true }))
          },
        })
      }
    }
    this.#showCode()
    if (!canRun()) return result.append(element('p', 'note', 'This page does not let dots run'))
    // Until it runs, this holds its place for the keyboard and screen readers: who gets here brings it into view, and so starts it.
    const wait = element('button', 'wait', 'Run')
    wait.ariaLabel = `Run, ${label}`
    this.#run = () => {
      near.disconnect()
      this.#run = undefined
      // While it has the focus it stays. From there, Tab leads into the result.
      if (this.#root.activeElement === wait) wait.addEventListener('blur', () => wait.remove())
      else wait.remove()
      this.#runner = createRunner(result, dot, {
        lang: this.closest<HTMLElement>('[lang]')?.lang.replace(/[^\w-]/g, '') || 'en',
        frameTitle: `Result, ${label}`,
        onRender: () => showError(),
        onError: showError,
        before: ANSWER,
        parsing: parsing(),
        signal,
      })
    }
    const near = new IntersectionObserver((seen) => (seen.at(-1)!.isIntersecting ? this.#run?.() : result.before(wait)), { rootMargin: NEAR })
    near.observe(all)
    wait.addEventListener('click', this.#run)
    signal.addEventListener('abort', () => near.disconnect())
  }
}

if (!customElements.get('dot-sixteen')) customElements.define('dot-sixteen', DotSixteen)

declare global {
  interface HTMLElementTagNameMap {
    'dot-sixteen': DotSixteen
  }
}
