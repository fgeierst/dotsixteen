// Loading HTML files that anyone may have written, and saving dots as files. In Chromium,
// because it needs the browser's HTML parser.
//   Loading:  every piece of text in a file ends up in the dot exactly once.
//   Saving:   a saved file is the page that the preview shows.
//   Both:     saving and loading may tidy up spaces, but keeps the meaning: the tokens of the JS,
//             the rules of the CSS, the text where spaces count. Doing it again changes nothing.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { parse } from 'acorn'
import * as fc from 'fast-check'
import { chromium } from 'playwright'
import { ahead, bundle, check } from './fuzz.mjs'

let browser, page
before(async () => {
  const { js } = await bundle('Files', `
    export * from '/packages/dot/src/file.ts'
    export { buildDocument } from '/packages/dot/src/preview.ts'`)
  browser = await chromium.launch()
  page = await browser.newPage()
  await page.addScriptTag({ content: js })
  await page.evaluate(`window.roundTrip = ${roundTrip}`)
})
after(() => browser?.close())

/** Runs in the page. */
function roundTrip(dot) {
  const { fromHtml, toHtml, buildDocument } = window.Files
  const squeeze = (text) => text.replace(/\s+/g, ' ').trim()
  const css = (text) => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(text)
    return [...sheet.cssRules].map((r) => r.cssText).join('\n')
  }
  /** The page, without what differs on purpose: spaces between the parts, and the preview's own script. */
  const look = (html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    doc.querySelectorAll('meta[charset], meta[name=viewport]').forEach((el) => el.remove())
    for (const node of [...doc.head.childNodes]) if (node.nodeType === 8 && node.data.startsWith(' README.md\n')) node.remove()
    const bridge = doc.head.querySelector('script')
    if (bridge?.text.includes('const patch=')) bridge.remove()
    const walk = (node) => {
      if (node.nodeType === 3) return /^(PRE|TEXTAREA)$/.test(node.parentNode.nodeName) ? JSON.stringify(node.data) : squeeze(node.data)
      if (node.nodeType !== 1) return node.nodeType === 8 ? `<!--${squeeze(node.data)}-->` : ''
      const inside = node.localName === 'style' ? [css(node.textContent)].filter(Boolean) : [...node.childNodes].map(walk).filter(Boolean)
      if (/^(style|script)$/.test(node.localName) && !inside.length && !node.attributes.length) return ''
      return `<${node.localName}${[...node.attributes].map((a) => ` ${a.name}=${JSON.stringify(a.value)}`).sort().join('')}>${inside.join('\n')}</>`
    }
    return walk(doc.documentElement)
  }
  const file = toHtml(dot)
  const once = fromHtml(file, 'file.html')
  const twice = fromHtml(toHtml(once), 'file.html')
  return {
    file, once, twice, shown: look(buildDocument(dot, 0).replace('//# sourceURL=dot.js\n', '')), saved: look(file), // Without a title it gets the name of the file.
    again: look(toHtml({ ...once, title: dot.title.trim() ? once.title : '' })),
    css: [css(dot.css), css(once.css)],
  }
}

/** In a file, `</script` and `<!--` in code are written so that they do not end it. */
const unescape = (code) => code.replaceAll('<\\/', '</').replaceAll('\\x3C!--', '<!--')

/** Every `#` becomes a word of its own, to find again. */
const mark = (parts) => {
  let n = 0
  return parts.join('').replace(/#/g, () => `w${++n}w`)
}
const words = (text) => (text.match(/w\d+w/g) ?? []).sort().join(' ')
const tokens = (js) => {
  try {
    const all = []
    parse(js, { ecmaVersion: 'latest', onToken: all })
    return all.map((t) => `${t.type.label} ${unescape(String(t.value instanceof Object ? t.value.value : t.value))}`)
  } catch {
    return null
  }
}

const SPACES = ['\n', '\n\n\n', '  ', '\n    ', '\t', ' ', '\n  \n \n\n']
const pieces = (own, max = 8) => fc.array(fc.oneof({ weight: 3, arbitrary: fc.constantFrom(...own) }, { weight: 1, arbitrary: fc.constantFrom(...SPACES) }), { maxLength: max })

const HTML = [
  '<p>#</p>', '<p title="#>">', '</p>', '#', '<br/>', '&amp;', '&lt;style>', '😀 #', '<b>#</b>', '<pre>\n#\n\n\n  #\n</pre>', '<textarea>  #\n\n\n#</textarea>',
  '<!-- # -->', '<!-- <style>#</style> -->', '<svg><style>.#{}</style><title>#</title></svg>', '<template><style>.#{}</style></template>',
  '<noscript><style>.#{}</style></noscript>', '<div class=\'#"\'>#</div>', '<script src="#"></script>', '<script type="application/json">"#"</script>', '<ul>\n  <li>#\n</ul>',
]
const CSS = [
  '.# { top: 1px }', '\n  .# {\n    top: 1px;\n  }\n', '/* # */', '.a::before { content: "#\\\n    #" }', '.a::after { content: "</style> #" }',
  '@media print { .# { top: 0 } }', '@import url("#.css");', '.# > p { top: 0 }', '}', '/* `#` */', '.\\3C # {}',
]
const JS = [
  'w("#")\n', '  w("#")\n', '\n  if (x) {\n    w("#")\n  }\n', '// #\n', '/* #\n   # */\n', 'w(`#\n    #\n\n\n`)\n', '  w(`#\n    #`)\n', 'w("#\\\n    #")\n', "w('</script> #')\n",
  'w("<!-- #")\n', ';/<!--#/.test(x)\n', 'w(`$${"#"}$&`)\n', 'let # = 1\n', 'w("#"\n', 'let a\n', 'document.write("#")\n',
]
const MD = ['# #\n', '#', '\n\n', '    code #\n', '- #  \n', '```html\n<script>#</script>\n```\n', '</script> #', '<\\/script> #', '<!-- # -->', 'a --> #', '--\\\\> #', '--!> #', '--', '>', '<!-- README.md\n#\n-->', '<style>#</style>', '---\n']
const TITLES = ['', '#', ' # ', '<b># & "#"</b>', '&amp; #', '#\u00a0', '</title> #', '😀']
const dots = fc.record({ title: fc.constantFrom(...TITLES), html: pieces(HTML), css: pieces(CSS, 5), js: pieces(JS, 5), md: pieces(MD, 5) }).map(({ title, html, css, js, md }) => {
  const [t, h, c, j, m] = mark([title, '\u0000', ...html, '\u0000', ...css, '\u0000', ...js, '\u0000', ...md]).split('\u0000')
  return { title: t, html: h, css: c, js: j, md: m }
})

test('fuzz: saving a dot as HTML and loading it keeps it', async (t) => {
  const roundTripped = await ahead(page, 800, dots, (dot) => window.roundTrip(dot))
  await check(t, 800, fc.property(dots, async (dot) => {
    const r = await roundTripped(dot)
    const at = `\nof ${JSON.stringify(dot)}\nis ${JSON.stringify(r.once)}`
    assert.equal(r.saved, r.shown, `the file must be the page that the preview shows${at}`)
    assert.deepEqual(r.twice, r.once, `the second time must change nothing${at}`)
    // Such a script stays in the HTML, because it matters where it is.
    const placed = dot.js.includes('document.write')
    for (const field of placed ? ['title', 'css'] : ['title', 'html', 'css', 'js']) assert.equal(words(r.once[field]), words(dot[field]), `the ${field} must keep its text${at}`)
    assert.equal(words(JSON.stringify(r.once)), words(JSON.stringify(dot)), `all text must stay${at}`)
    assert.equal(r.once.md, dot.md.trimEnd(), `the README must stay exactly as it is${at}`)
    assert.equal(r.css[1], r.css[0], `the CSS must keep its rules${at}`)
    const was = !placed && tokens(dot.js)
    if (was) assert.deepEqual(tokens(r.once.js), was, `the JS must keep its tokens${at}`)
    assert.equal(r.again, r.saved, `the loaded dot must be the same page${at}`)
  }))
})

/**
 * Unfinished tags, which swallow what comes next. KNOWN LIMIT: not `<script`, because it takes the
 * next tag for its attributes, and a script that moves to the JS loses those.
 */
const BROKEN = ['<', '<sty', '"', '<!--', '<style>', '</style>', '</script>']
/** What only whole pages have. */
const PAGE = [
  ...HTML, '<!DOCTYPE html>\n', '<html lang="#">\n', '<html>', '<head>\n', '</head>\n', '<body class="#">\n', '<body>', '</body>\n', '</html>\n',
  '<meta charset="utf-8">\n', '<meta name="#">\n', '<title>#</title>\n', '<title>a &amp; #</title>', '<link rel="stylesheet" href="#.css">\n', '<link rel="icon" href="#">\n',
  '<style>\n  .# { top: 0 }\n</style>\n', '<STYLE media="print">.# { top: 0 }</STYLE >', '<style>@import "#.css"; .# {}</style>', '<style type="text/x">#</style>',
  '<script>w("#")</script>\n', '  <script>\n    w("#")\n  </script>\n', '<script type="module">import # from "#"</script>', '<script>w("#"</script>',
  '<script>document.write("#")</script>', '<script>let one = "#"</script>', '<script>w("<!-- #")</script>', '\r\n',
]

test('fuzz: loading a file loses and doubles no text', async (t) => {
  const files = fc.oneof({ weight: 3, arbitrary: pieces(PAGE, 14) }, { weight: 1, arbitrary: pieces([...PAGE, ...BROKEN, ...BROKEN], 14) })
  const loaded = await ahead(page, 1500, files.map(mark), (source) => {
    const { fromHtml, toHtml } = window.Files
    const once = fromHtml(source, 'file.html')
    // Of a broken page the browser itself drops some, such as the attributes of a second <body>.
    const doc = new DOMParser().parseFromString(once.html, 'text/html')
    const { childNodes } = doc
    doc.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'title')[0]?.remove() // The title of the dot takes its place.
    const kept = /<(html|head|body)[\s>]/i.test(once.html) ? [...childNodes].map((n) => n.outerHTML ?? n.nodeValue).join() : once.html
    const exact = [source, once.html].map((html) => [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('pre, textarea')].map((el) => el.textContent))
    return [once, fromHtml(toHtml(once), 'file.html'), JSON.stringify([kept, once.title, once.css, once.js]), exact]
  })
  await check(t, 1500, fc.property(files, async (parts) => {
    const source = mark(parts)
    const [once, twice, kept, exact] = await loaded(source)
    assert.equal(words(JSON.stringify(once)), words(source), `the dot must have every word once\nis ${JSON.stringify(once)}`)
    if (parts.some((p) => BROKEN.includes(p))) return // What those swallow depends on what follows.
    assert.deepEqual(exact[1], exact[0], 'the text in <pre> and <textarea> must stay as it is')
    assert.equal(words(JSON.stringify(twice)), words(kept), `also after saving and loading it\nis ${JSON.stringify(once)}\nthen ${JSON.stringify(twice)}`)
  }))
})

test('loading keeps blank lines and spaces that are part of a text', async () => {
  const load = (html) => page.evaluate((html) => window.Files.fromHtml(html, 'a.html'), html)
  assert.equal((await load('<p>x</p>\n<pre>a\n\n\n  b</pre>')).html, '<p>x</p>\n<pre>a\n\n\n  b</pre>')
  assert.equal((await load('<style>\n  a::before { content: "a\\\n    b" }\n</style>')).css, '  a::before { content: "a\\\n    b" }')
  const module = 'import a from "./a.js"\na()'
  assert.deepEqual(await load(`<p>x</p><script type="module">${module}</script>`), { title: 'a', html: '<p>x</p>', css: '', js: module, md: '' })
  assert.match(await page.evaluate((js) => window.Files.toHtml({ title: '', html: '', css: '', js, md: '' }), module), /<script type="module">/)
  const two = `<script type="module">${module}</script>\n<script type="module">${module}</script>`
  const both = await load(two)
  assert.deepEqual([both.html, both.js], [two.slice(0, two.indexOf('</script>') + 9), module], 'modules run in order, so only the last can move')
  assert.equal((await load('<style>\n@import "a.css";\n  a {}\nb {}\n</style>')).css, '@import "a.css";\n\n  a {}\nb {}')
})

test('the README is a comment in the head, below the title', async () => {
  const [plain, whole, other, again] = await page.evaluate(() => {
    const { toHtml, fromHtml } = window.Files
    const dot = { title: 't', html: '<p>x</p>', css: '', js: '', md: '# Hi\n\na --> b' }
    const page = { ...dot, html: '<!-- license -->\n<html lang="de"><body>x</body></html>' }
    const once = fromHtml(toHtml(page), 'a')
    return [toHtml(dot), toHtml(page), fromHtml('<!-- license -->\n<p>x</p>', 'a'), [once, fromHtml(toHtml(once), 'a')]]
  })
  const readme = '<title>t</title>\n<!-- README.md\n# Hi\n\na --\\> b\n-->\n'
  assert.ok(plain.startsWith('<!doctype html>') && plain.includes(readme), plain)
  assert.ok(whole.startsWith('<!doctype html>\n<!-- license -->\n<html lang="de">') && whole.includes(readme) && whole.indexOf('charset') < whole.indexOf(readme), whole)
  assert.equal(again[0].md, '# Hi\n\na --> b')
  assert.deepEqual(again[1], again[0], 'the second time changes nothing')
  assert.deepEqual([other.html, other.md], ['<!-- license -->\n<p>x</p>', ''], 'other comments stay')
})

test('saving keeps comments outside of <html>', async () => {
  const file = await page.evaluate(() => window.Files.toHtml({ title: '', html: '<!-- license -->\n<html lang="de"><body>x</body></html>', css: '', js: '', md: '' }))
  assert.match(file, /^<!doctype html>\n<!-- license -->\n<html lang="de">/)
})

test('loading stays fast on hostile files', async (t) => {
  const PIECES = ['<!--', '<style>', '<style ', '<script>', '<svg>', '<title>', '<style a="', '"', '<body ', ' ', '\t\n', '\n', '</style', '<style>@import "a', '<style>/*', '<p>', '<script>x</script>\n', '<style>a{}</style>\n', '<link rel=stylesheet href=a>']
  const slow = await page.evaluate((pieces) => pieces.map((piece) => {
    const start = performance.now()
    window.Files.fromHtml(piece.repeat(20_000 / piece.length), 'a')
    return [piece, Math.round(performance.now() - start)]
  }), PIECES)
  t.diagnostic(JSON.stringify(slow))
  for (const [piece, ms] of slow) assert.ok(ms < 1000, `20 kB of ${JSON.stringify(piece)} took ${ms} ms`)
})
