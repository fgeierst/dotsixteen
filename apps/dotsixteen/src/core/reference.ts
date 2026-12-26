// A page of MDN beside the code, in a panel that is not modal: one can go on typing while it is open. It
// takes the place of the result, so that there are never more than two panes, see reference.css. The page is built from what /mdn
// sends, tag by tag, so that nothing gets in that we do not know. Its examples run in a sandbox, like dots.
import type { App } from './commands'
import { element, icon, style, text } from './element'
import { BROWSERS, loadPage, loadSupport, MDN, pageUrl, slugOf, type Page, type Part } from './mdn'
import css from './reference.css?inline'

/** Loading says so only if it takes longer than this. */
const PATIENCE = 300
const ICONS = { back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18' }

const KEEP = new Set('A ABBR B BLOCKQUOTE BR CAPTION CODE DD DEL DFN DL DT EM FIGCAPTION FIGURE I IMG INS KBD LI MARK OL P PRE Q S SAMP SMALL STRONG SUB SUP TBODY TD TFOOT TH THEAD TIME TR U UL VAR WBR'.split(' '))
const DROP = new Set('SCRIPT STYLE TEMPLATE OBJECT EMBED VIDEO AUDIO'.split(' '))
const LANGUAGES: Record<string, string> = { html: 'html', svg: 'html', xml: 'html', css: 'css', js: 'js', javascript: 'js', json: 'js', ts: 'js', jsx: 'js' }

type Sources = { html: string; css: string; js: string }

const languageOf = (pre: Element) => LANGUAGES[[...pre.classList].find((c) => c in LANGUAGES) ?? '']

/** Its code runs, but it can reach neither us nor MDN. */
function frame(title: string, { html, css, js }: Sources, base: string, height: string) {
  const el = element('iframe', { className: 'sample', title, loading: 'lazy' })
  el.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals')
  el.style.height = `${Math.min(Math.max(parseInt(height) || 200, 60), 640)}px`
  const safe = (code: string, tag: string) => code.replace(new RegExp(`</(${tag})`, 'gi'), '<\\/$1')
  el.srcdoc = `<!doctype html><html lang="en"><meta charset="utf-8"><base href="${base}"><style>body { font: 1rem/1.5 system-ui, sans-serif }\n${safe(css, 'style')}</style><body>${html}<script>${safe(js, 'script')}</script>`
  return el
}

/** Turns the parts of a page into elements. */
function build(app: App, page: Page, open: (slug: string, hash: string) => void) {
  const base = pageUrl(page.slug)
  const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body
  const bodies = page.parts.map(({ html }) => (html === undefined ? undefined : parse(html)))
  const blocks = bodies.flatMap((b) => [...(b?.querySelectorAll('pre') ?? [])])
  const values = blocks.filter((p) => p.classList.contains('interactive-example-choice'))
  /** The code of an example is all blocks that carry its name. */
  const sources = (name: string) => {
    const all: Sources = { html: '', css: '', js: '' }
    for (const pre of blocks) {
      const language = languageOf(pre) as keyof Sources | undefined
      if (language && pre.classList.contains(name)) all[language] += `${pre.textContent}\n`
    }
    return all
  }

  const colored = (pre: Element) => {
    const code = pre.textContent!.replace(/\n$/, '')
    const language = languageOf(pre)
    const el = element('pre')
    let at = 0
    for (const [start, end, group] of language ? app.tokenize(code, language) : []) {
      if (start < at) continue
      el.append(text(code.slice(at, start)), element('b', { className: group }, code.slice(start, end)))
      at = end
    }
    el.append(text(code.slice(at)))
    return el
  }

  /** The example at the top: its result, and values to try in it. */
  const demo = () => {
    const code = sources('interactive-example')
    if (!code.html) return []
    const show = (value: string) => frame('Example', { ...code, css: `body { display: grid; place-items: center; min-height: 100vh; margin: 0 }\n${code.css}\n${value && `#example-element { ${value} }`}` }, base, '260')
    let shown = show(values[0]?.textContent ?? '')
    const buttons = values.map((pre, i) => {
      const button = element('button', { type: 'button', className: 'try', ariaPressed: String(!i) }, ...colored(pre).childNodes)
      button.addEventListener('click', () => {
        for (const b of buttons) b.ariaPressed = String(b === button)
        const next = show(pre.textContent!)
        shown.replaceWith(next)
        shown = next
      })
      return button
    })
    return [shown, ...(buttons.length ? [element('div', { role: 'group', ariaLabel: 'Values to try' }, ...buttons)] : [])]
  }

  const link = (a: Element) => {
    const el = element('a', { target: '_blank', rel: 'noopener' })
    const url = URL.parse(a.getAttribute('href') ?? '', base)
    if (!url || !/^https?:$/.test(url.protocol)) return element('span')
    el.href = url.href
    el.addEventListener('click', (e) => {
      const slug = slugOf(url.href)
      if (!slug || e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      open(slug, decodeURIComponent(url.hash.slice(1)))
    })
    return el
  }

  const clean = (from: Node): Node[] => [...from.childNodes].flatMap((node): Node[] => {
    if (node instanceof Text) return [text(node.data)]
    if (!(node instanceof HTMLElement) || DROP.has(node.tagName)) return []
    const has = (name: string) => node.classList.contains(name)
    if (node.tagName === 'INTERACTIVE-EXAMPLE') return demo()
    if (has('example-header')) return []
    if (node.tagName === 'IFRAME') {
      const name = node.dataset.liveId
      return name ? [frame(node.title || 'Example', sources(`live-sample---${name}`), base, node.getAttribute('height') ?? '')] : []
    }
    // Where there are values to try, those are the example. Else it is the code.
    if (node.tagName === 'PRE') return has('hidden') || has('interactive-example-choice') || (has('interactive-example') && values.length) ? [] : [colored(node)]
    const inside = clean(node)
    if (node.tagName === 'TABLE') {
      const table = element('table')
      table.append(...inside)
      return [scroller(table)]
    }
    const heading = /^H([2-5])$/.exec(node.tagName)
    let el: HTMLElement
    if (heading) el = element(`h${Number(heading[1]) + 1}` as 'h3')
    else if (has('notecard')) el = element('div', { className: 'card' })
    else if (!KEEP.has(node.tagName)) return inside
    else el = node.tagName === 'A' ? link(node) : element(node.tagName.toLowerCase() as 'p')
    if (el instanceof HTMLImageElement) {
      el.src = new URL(node.getAttribute('src') ?? '', base).href
      Object.assign(el, { alt: node.getAttribute('alt') ?? '', loading: 'lazy' })
    }
    for (const name of ['colspan', 'rowspan', 'scope', 'start']) if (node.hasAttribute(name)) el.setAttribute(name, node.getAttribute(name)!)
    // Our page has ids of its own, such as `css`.
    if (node.id) el.id = `mdn-${node.id}`
    el.append(...inside)
    return [el]
  })

  const scroller = (table: HTMLElement, className = '') => element('div', { className: `table ${className}`, role: 'group', ariaLabel: 'Table', tabIndex: 0 }, table)

  const support = (query: string) => {
    const place = element('p', { className: 'quiet' }, 'Loading…')
    loadSupport(query).then(({ features }) => {
      const row = (cells: HTMLElement[]) => element('tr', {}, ...cells)
      const table = element('table', {},
        element('thead', {}, row(['Feature', ...BROWSERS].map((b) => element('th', { scope: 'col' }, b)))),
        element('tbody', {}, ...features.map(({ name, note, versions }) => row([
          element('th', { scope: 'row' }, ...clean(parse(name)) as HTMLElement[], ...(note ? [element('div', { className: 'quiet' }, note)] : [])),
          ...versions.map((v) => element('td', {}, v)),
        ]))))
      const partly = features.some((f) => f.versions.some((v) => v.endsWith('*')))
      place.replaceWith(scroller(table, 'support'), ...(partly ? [element('p', { className: 'small' }, '* Only in part')] : []))
    }).catch(() => (place.textContent = 'Not loaded: it is on the page at MDN'))
    return place
  }

  const section = ({ id, title, sub, support: query, specs }: Part, i: number): Node[] => {
    const heading = title && element(sub ? 'h4' : 'h3', { id: `mdn-${id}` })
    if (heading) heading.append(...clean(parse(title)))
    const inside = query ? [support(query)] : specs ? [element('ul', {}, ...specs.map((s) => element('li', {}, element('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.title))))] : bodies[i] ? clean(bodies[i]) : []
    return [...(heading ? [heading] : []), ...inside.filter((n) => !(n instanceof Text) || n.data.trim())]
  }

  const [first, ...rest] = page.parts.map(section)
  const since = page.since && new Date(page.since).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const status = page.limited ? 'Not in all main browsers' : since ? `In all main browsers since ${since}` : ''
  return [
    ...(first ?? []),
    ...(status ? [element('p', { className: 'quiet' }, status)] : []),
    ...rest.flat(),
    element('p', { className: 'small' }, 'From MDN Web Docs, by ', element('a', { href: `${base}/contributors.txt`, target: '_blank', rel: 'noopener' }, 'its contributors'), ', ', element('a', { href: 'https://creativecommons.org/licenses/by-sa/2.5/', target: '_blank', rel: 'noopener' }, 'CC BY-SA 2.5'), '. ', element('a', { href: base, target: '_blank', rel: 'noopener' }, 'Open on MDN')),
  ]
}

function createPanel(app: App) {
  style(css)
  const shell = document.getElementById('app')!
  const main = document.querySelector<HTMLElement>('main')!
  const preview = main.querySelector<HTMLElement>('.preview')!

  const key = (name: string, path: string) => element('button', { type: 'button', className: 'key', ariaLabel: name, title: name }, icon(path))
  const back = key('Back', ICONS.back)
  const exit = key('Close MDN', ICONS.close)
  const title = element('h2')
  const kind = element('p')
  const content = element('div', { className: 'page', tabIndex: 0, role: 'group', ariaLabel: 'Page' })
  const panel = element('section', { id: 'mdn', ariaLabel: 'MDN' }, element('header', {}, back, element('div', { className: 'name' }, title, kind), exit), content)
  const skip = element('button', { type: 'button', className: 'key' }, 'Skip to MDN')
  skip.addEventListener('click', () => content.focus())

  type Step = { slug: string; name: string; hash: string; top: number }
  let trail: Step[] = []
  /** Where the focus was before it went into the panel. */
  let from: Element | null = null
  /** Counts up, so that a slow answer does not replace a newer one. */
  let latest = 0

  const say = (step: Step, name: string, what: string) => {
    step.name = title.textContent = name
    kind.textContent = what
  }

  const show = async (step: Step) => {
    const turn = ++latest
    // Not `disabled`: that would drop the focus of who has just pressed it.
    back.ariaDisabled = trail.length > 1 ? null : 'true'
    say(step, step.name, 'MDN')
    const slow = setTimeout(() => content.replaceChildren(element('p', { className: 'quiet' }, 'Loading…')), PATIENCE)
    try {
      const page = await loadPage(step.slug)
      if (turn !== latest) return
      say(step, page.title, ['MDN', page.kind].filter(Boolean).join(', '))
      step.slug = page.slug
      content.replaceChildren(...build(app, page, go))
      content.scrollTop = step.top
      if (!step.top) scrollTo(step.hash)
      app.tell(`${page.title}, on MDN`)
    } catch (status) {
      if (turn !== latest) return
      const missing = status === 404
      const problem = missing ? `MDN has no page about ${step.name}` : `Not loaded: ${navigator.onLine ? 'MDN does not answer' : 'you are offline'}`
      const again = element('button', { type: 'button', className: 'word' }, 'Try again')
      again.addEventListener('click', () => {
        content.focus()
        void show(step)
      })
      const search = element('a', { href: `${MDN}/en-US/search?${new URLSearchParams({ q: step.name })}`, target: '_blank', rel: 'noopener' }, 'Search on MDN')
      content.replaceChildren(element('p', { className: missing ? '' : 'failed' }, problem), missing ? element('p', {}, search) : again)
      app.tell(problem)
    } finally {
      clearTimeout(slow)
    }
  }

  const scrollTo = (hash: string) => {
    const target = hash && document.getElementById(`mdn-${hash}`)
    if (target) content.scrollTop += target.getBoundingClientRect().top - content.getBoundingClientRect().top - 16
  }

  /** On from a page that is open, to another or to a place in it. */
  const go = (slug: string, hash: string) => {
    const now = trail.at(-1)
    if (now?.slug === slug) return scrollTo(hash)
    if (now) now.top = content.scrollTop
    const step = { slug, name: slug.split('/').at(-1)!.replaceAll('_', ' '), hash, top: 0 }
    trail.push(step)
    // The link that was pressed goes away.
    if (content.contains(document.activeElement)) content.focus({ preventScroll: true })
    void show(step)
  }

  const isOpen = () => panel.isConnected
  const close = () => {
    if (!isOpen()) return
    latest++
    trail = []
    const inside = panel.contains(document.activeElement) || document.activeElement === skip
    app.transition('panes', () => {
      for (const el of [panel, skip]) el.remove()
      content.replaceChildren()
      shell.removeAttribute('data-reading')
      if (inside) (from?.isConnected ? (from as HTMLElement) : document.querySelector<HTMLElement>('.logo')!).focus()
    })
  }

  back.addEventListener('click', () => {
    if (trail.length < 2) return
    trail.pop()
    void show(trail.at(-1)!)
  })
  exit.addEventListener('click', close)
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    e.preventDefault()
    close()
  })
  panel.addEventListener('focusin', ({ relatedTarget }) => {
    if (relatedTarget instanceof HTMLElement && !panel.contains(relatedTarget) && relatedTarget !== skip) from = relatedTarget
  })

  // Who asks for the result gets it.
  new MutationObserver(() => {
    if (!isOpen() || main.dataset.view !== 'result') return
    const lost = document.activeElement === document.body
    close()
    if (lost) preview.querySelector<HTMLElement>('iframe:not([inert])')?.focus()
  }).observe(main, { attributeFilter: ['data-view'] })

  return (slug: string, name: string) => {
    const [path, hash = ''] = slug.split('#')
    const step = { slug: path, name, hash, top: 0 }
    if (isOpen()) {
      const now = trail.at(-1)
      if (now?.slug === path && content.childElementCount) return scrollTo(hash)
      if (now) now.top = content.scrollTop
      trail.push(step)
      return void show(step)
    }
    from = document.activeElement
    trail = [step]
    // It goes beside the code, so that has to be there.
    if (main.dataset.view === 'result') app.layout.toggle('result', false)
    app.transition('panes', () => {
      shell.dataset.reading = ''
      main.append(panel)
      document.querySelector('.skip')!.append(skip)
    })
    void show(step)
  }
}

let panel: ReturnType<typeof createPanel> | undefined
/** Opens a page beside the code. The focus stays where it is. */
export const openPage = (app: App, slug: string, name: string) => (panel ??= createPanel(app))(slug, name)
