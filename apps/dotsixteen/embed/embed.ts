// A dot in an <iframe>, for pages that allow no scripts of others, such as an LMS: /embed/?view=split#dot=1…
// The bar is always there: it tells whose page this is, and that the dot in it could be from anyone.
import css from './embed.css?inline'
import '@dotsixteen/dot/dot-sixteen'
import tokens from '@dotsixteen/dot/tokens.css?inline'
import { decodeDot, encodeDot } from '@dotsixteen/dot/codec'

for (const text of [tokens, css]) {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(text)
  document.adoptedStyleSheets.push(sheet)
}

async function show() {
  const link = new URLSearchParams(location.hash.slice(1)).get('dot') ?? ''
  // In a tab of its own there is no reason for less than the editor.
  if (top === self) return location.replace(`../${location.hash}`)
  const dot = await decodeDot(link).catch(() => undefined)
  const bar = document.createElement('footer')
  const open = document.createElement('a')
  open.target = '_blank'
  open.textContent = 'Open in dotsixteen'
  open.href = `../${dot ? location.hash : ''}`
  const name = document.createElement('p')
  name.textContent = dot ? dot.title || 'Untitled' : 'This link holds no dot'
  bar.append(name, open)
  const main = document.createElement('main')
  document.body.replaceChildren(main, bar)
  if (!dot) return
  document.title = `${name.textContent} · dotsixteen`
  const el = document.createElement('dot-sixteen')
  el.setAttribute('view', new URLSearchParams(location.search).get('view') ?? 'split')
  el.setAttribute('label', name.textContent!)
  el.dot = dot
  // The link takes the edits along.
  let edits = 0
  el.addEventListener('change', async () => {
    const edit = ++edits
    const text = await encodeDot(el.dot)
    if (edit === edits) open.href = `../#dot=${text}`
  })
  main.append(el)
}
void show()
addEventListener('hashchange', show)
