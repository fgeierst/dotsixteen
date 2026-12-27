// A dot in an <iframe>, for pages that allow no scripts of others, such as an LMS: /embed/?view=split#dot=1…
// The bar is always there: it tells whose page this is, and that the dot in it could be from anyone.
import css from './embed.css?inline'
import '@dotsixteen/dot/dot-sixteen'
import tokens from '@dotsixteen/dot/tokens.css?inline'
import { decodeDot, encodeDot } from '@dotsixteen/dot/codec'
import { element, style } from '../src/core/element'

style(tokens)
style(css)

async function show() {
  const link = new URLSearchParams(location.hash.slice(1)).get('dot') ?? ''
  // In a tab of its own there is no reason for less than the editor.
  if (top === self) return location.replace(`../${location.hash}`)
  const dot = await decodeDot(link).catch(() => undefined)
  const name = dot ? dot.title || 'Untitled' : 'This link holds no dot'
  const open = element('a', { target: '_blank', href: `../${dot ? location.hash : ''}` }, 'Open in dotsixteen')
  const main = element('main')
  document.body.replaceChildren(main, element('footer', {}, element('h1', {}, name), open))
  if (!dot) return
  document.title = `${name} · dotsixteen`
  const el = element('dot-sixteen', { dot })
  el.setAttribute('view', new URLSearchParams(location.search).get('view') ?? 'split')
  el.setAttribute('label', name)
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
