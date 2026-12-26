// Dots as files and as Markdown. Loaded when first used, so it must not import code
// that the app itself uses: that would split the app bundle.
import type { Dot } from './dot'

const ATTRS = `(?:"[^"]*"|'[^']*'|[^>"'])*`
/**
 * The parts of a page that a dot keeps elsewhere, or adds by itself. Works on the text, not
 * on a parsed page, so that the rest of the HTML stays exactly as it was written.
 * What is in comments and in the elements of the first group belongs to them, and stays.
 * But a comment that starts with the name README.md is the README of a saved dot.
 */
const PARTS = new RegExp(
  `<!-- README\\.md\\n(?<readme>(?:(?!-->)[^])*?)\\n-->\\n?|<!--[^]*?-->|<(?<whole>noscript|template|textarea|svg)(?=[\\s>/])${ATTRS}>[^]*?</\\k<whole>\\s*>|` +
    `(?<indent>^[ \\t]*)?(?:<(?<block>style|script|title)(?=[\\s>/])(?<blockAttrs>${ATTRS})>(?<content>[^]*?)</\\k<block>\\s*>|` +
    `<(?<tag>!doctype|/?html|/?head|/?body|meta|link)(?=[\\s>/])(?<attrs>${ATTRS})>)(?<end>[ \\t]*\\n)?`,
  'gim',
)
const JS_TYPE = /^(|module|(text|application)\/(java|ecma)script)$/i
/** Scripts that care about where they are. */
const PLACED = /\bdocument\.(write(ln)?|currentScript)\b/
const IMPORT = /\/\*[^]*?\*\/|@import\s+(?:url\((?:"[^"]*"|'[^']*'|[^)]*)\)|"[^"]*"|'[^']*')[^;]*;?(?:\s*\n)?/gi

const element = (attrs: string) => new DOMParser().parseFromString(`<i ${attrs}>`, 'text/html').querySelector('i')!
const decode = (text: string) => new DOMParser().parseFromString(`<title>${text}</title>`, 'text/html').title

const parses = (js: string) => {
  try {
    new Function(js)
    return true
  } catch {
    return false
  }
}

/** As in module.ts. */
const isModule = (js: string) => /\b(import|export|await)\b/.test(js) && !parses(js)

/** Where spaces and blank lines may be part of a text. */
const EXACT = /`|\\\n|<pre|<textarea/i

/** Without the indentation that all lines share, unless that could be part of a text. */
function tidy(code: string) {
  const text = code.replace(/^(\s*\n)+/, '').trimEnd()
  if (EXACT.test(text)) return text
  const shared = Math.min(...text.split('\n').filter((line) => line.trim()).map((line) => line.search(/\S/)))
  return shared > 0 && shared < Infinity ? text.replace(new RegExp(`^[ \\t]{1,${shared}}`, 'gm'), '') : text
}

/** Splits a page into a dot, wherever in it the styles and scripts are. */
export function fromHtml(source: string, fileName: string): Dot {
  const page = source.replace(/\r\n?/g, '\n')
  let md = ''
  let title: string | undefined
  const styles: string[] = []
  const scripts: string[] = []
  const imports: string[] = []
  const kept = new Set<string>()
  const last = (block: string) => [...page.matchAll(PARTS)].findLast(({ groups }) => groups!.block?.toLowerCase() === block)?.index ?? -1
  const lastStyle = last('style')
  const lastScript = last('script')

  /** Whether the dot has it now, so that it can go from the HTML. */
  const take = (name: string, attrs: string, content: string, index: number): boolean => {
    if (name === '!doctype' || name === 'head' || name === '/head') return true
    if (name[0] === '/') return !kept.has(name.slice(1))
    const el = element(attrs)
    const get = (attr: string) => el.getAttribute(attr)?.trim() ?? ''
    if (name === 'html' || name === 'body') {
      // The browser adds these attributes to the page of the dot.
      if (![...el.attributes].some((a) => !(name === 'html' && a.name === 'lang' && a.value === 'en'))) return true
      kept.add(name)
      return false
    }
    if (name === 'meta') return el.hasAttribute('charset') || /^viewport$/i.test(get('name')) || /^content-type$/i.test(get('http-equiv'))
    if (name === 'title') {
      if (title !== undefined) return false
      title = decode(content)
      return true
    }
    if (name === 'link') {
      // The HTML comes after the CSS, so a stylesheet left there would start to win over it.
      if (index > lastStyle || !/^stylesheet$/i.test(get('rel')) || !get('href') || el.hasAttribute('disabled')) return false
      imports.push(`@import url(${JSON.stringify(get('href'))})${get('media') && ` ${get('media')}`};`)
      return true
    }
    if (name === 'style') {
      if (!/^(text\/css)?$/i.test(get('type'))) return false
      // Imports only work at the top.
      const css = tidy(content.replace(IMPORT, (found) => (found[0] === '@' ? (imports.push(found.trim().replace(/;?$/, ';')), '') : found)))
      const media = get('media')
      if (css) styles.push(media && !/^all$/i.test(media) ? `@media ${media} {\n${css}\n}` : css)
      return true
    }
    if (el.hasAttribute('src') || el.hasAttribute('nomodule') || !JS_TYPE.test(get('type')) || PLACED.test(content)) return false
    const js = tidy(content)
    // All scripts become one. One that does not fit in stays, such as a module with imports: that has to be the only one,
    // and the last, because modules run in order. A broken one fits if it is the first: it may be the unfinished script of a saved dot.
    if (!parses([...scripts, js].join('\n;\n')) && (scripts.length || (/^module$/i.test(get('type')) && !(index === lastScript && isModule(js))))) return false
    if (js) scripts.push(js)
    return true
  }

  const html = page.replace(PARTS, (all, ...rest) => {
    const { indent, block, blockAttrs, content, tag, attrs, end, readme } = rest.at(-1) as Record<string, string | undefined>
    if (readme && !md) {
      md = readme.replace(/--\\(?=\\*!?>)/g, '--')
      return ''
    }
    const name = (block ?? tag)?.toLowerCase()
    if (!name || !take(name, blockAttrs ?? attrs ?? '', content ?? '', rest.at(-3))) return all
    return indent !== undefined && end !== undefined ? '' : (indent ?? '') + (end ?? '')
  })
  return {
    title: title?.trim() || fileName.replace(/\.[^.]*$/, ''),
    html: tidy(EXACT.test(html) ? html : html.replace(/\n(?:[ \t]*\n){2,}/g, '\n\n')),
    css: [imports.join('\n'), ...styles].filter(Boolean).join('\n\n'),
    js: scripts.join('\n\n'),
    md,
  }
}

const lines = (code: string) => (code.trim() ? `\n${code.trimEnd()}\n` : '')

/** A page that works by itself, and that `fromHtml` takes apart again. */
export function toHtml({ title, html, css, js, md }: Dot): string {
  // Escaped as in preview.ts.
  const style = lines(css).replace(/<\/(style)/gi, '<\\/$1')
  const script = lines(js).replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '\\x3C!--')
  // What would end the comment gets one more backslash than there is, to take off again.
  const readme = md.trim() && ` README.md${lines(md).replace(/--(?=\\*!?>)/g, '--\\')}`
  // The HTML may be a whole page, such as the one Emmet makes of `!`. Then the rest goes into it.
  if (/<(html|head|body)[\s>]/i.test(html)) {
    const page = new DOMParser().parseFromString(html, 'text/html')
    const add = (parent: Element, name: string, text: string) => {
      const el = page.createElement(name)
      el.textContent = text
      parent.append(el, document.createTextNode('\n'))
      return el
    }
    page.documentElement.lang ||= 'en'
    if (!page.querySelector('meta[charset]')) {
      const meta = page.createElement('meta')
      meta.setAttribute('charset', 'utf-8')
      page.head.prepend(document.createTextNode('\n'), meta)
    }
    if (!page.querySelector('meta[name=viewport]')) {
      const meta = add(page.head, 'meta', '') as HTMLMetaElement
      meta.name = 'viewport'
      meta.content = 'width=device-width'
    }
    page.title = title
    // Below the charset, which has to be near the start.
    if (readme) [...page.head.querySelectorAll('meta, title')].at(-1)!.after('\n', page.createComment(readme), '\n')
    if (style) add(page.head, 'style', style)
    if (script) Object.assign(add(page.body, 'script', script), isModule(js) && { type: 'module' })
    // Comments may be outside of <html>, such as a license at the top.
    return `<!doctype html>\n${[...page.childNodes].map((n) => (n === page.documentElement ? page.documentElement.outerHTML : n.nodeType === 8 ? `<!--${n.nodeValue}-->` : '')).filter(Boolean).join('\n')}\n`
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</title>
${readme && `<!--${readme}-->\n`}${style && `<style>${style}</style>\n`}</head>
<body>${lines(html) || '\n'}${script && `<script${isModule(js) ? ' type="module"' : ''}>${script}</script>\n`}</body>
</html>
`
}

/** What CodePen fills a new pen with: https://blog.codepen.io/documentation/prefill/ */
export const toPen = ({ title, html, css, js, md }: Dot): string =>
  JSON.stringify({
    title, description: md, html, css, js,
    // Every dot has it, but a pen does not.
    head: '<meta name="viewport" content="width=device-width">',
    ...(isModule(js) && { js_module: true }),
  })

/** A name that every system accepts. */
export const fileName = (title: string) => `${title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').replace(/^[.\s]+|[.\s]+$/g, '') || 'Untitled'}.html`

/** The README, and below it the code. */
export const toMarkdown = (dot: Dot): string =>
  [...(dot.md.trim() ? [`${dot.md.trim()}\n`] : []), ...(['html', 'css', 'js'] as const)
    .map((field) => {
      // Longer than any run of backticks in the code.
      const fence = '`'.repeat(Math.max(3, ...Array.from(dot[field].matchAll(/`+/g), ([run]) => run.length + 1)))
      return `${fence}${field}\n${dot[field].trimEnd()}\n${fence}\n`
    })].join('\n')
