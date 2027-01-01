// Values in CSS and HTML that are one of a few words, as in `display: flex` or `type="email"`. They are underlined,
// and a click, or Alt and an arrow key, lists the others. Loads with the dots, a second after the start.
import * as names from 'virtual:names'
import { from, isValue, styleLists, valuesOf } from '@dotsixteen/dot/editor/list'
import type { App } from './commands'
import { element, growFrom, style } from './element'
import css from './options.css?inline'
import { pieceAt, pieceAtCaret } from './pieces'
import { marking } from '@dotsixteen/dot/editor/editor'
import { historyKey } from '@dotsixteen/dot/editor/history'
import { GROUPS } from '@dotsixteen/dot/editor/languages'
import { splice } from '@dotsixteen/dot/editor/splice'

/** What is used most comes first, where there are many. */
const FIRST: Record<string, string> = {
  display: 'block flex grid none inline inline-block inline-flex contents',
  cursor: 'pointer default auto text grab grabbing move not-allowed wait none',
  overflow: 'auto hidden scroll visible',
  'align-items': 'stretch center start end baseline',
  'justify-content': 'start center end space-between space-around space-evenly',
}
/** Their words are names that somebody chose, or only a few of many. */
const OPEN = /^(font|font-family|will-change|transition-property|animation(-name)?|(counter|grid-(area|row|column)).*)$/

/** Only the whole value of a property: in `1px solid`, the table does not know which words fit. */
const DECLARATION = /(?<![\w-])([a-z-]{1,40})(\s*:\s*)([a-z][a-z-]{0,40})(?=\s*(?:!important\s*)?(?:[;}"']|$))/g
const ATTRIBUTE = /(?<=\s)([a-z-]{1,40})(\s*=\s*["']?)([a-z_][^\s"'<>=]{0,40})(?=["'\s>])/gi

const cssOptions = (property: string) => {
  const all = [...valuesOf(property)].filter((value) => CSS.supports(property, value))
  return [...new Set([...from(FIRST, property).filter((value) => all.includes(value)), ...all])]
}
const htmlOptions = (tag: string, attribute: string) => {
  const own = from(names.attributeValues, `${tag} ${attribute}`)
  return own.length ? own : from(names.attributeValues, attribute)
}
const known = new Map<string, boolean>()
/** Asked for all that comes into view, so it does not collect the options. */
const hasCssOptions = (property: string, value: string) => {
  const key = `${property}:${value}`
  if (!known.has(key)) known.set(key, !OPEN.test(property) && CSS.supports(property, value) && isValue(property, value) && valuesOf(property).some((other) => other !== value && CSS.supports(property, other)))
  return known.get(key)!
}

type Value = { start: number; text: string; name: string; options: () => string[] }

/** The values with options in text[from, to). */
function* valuesIn(text: string, from: number, to: number, html: boolean): Generator<Value & { nameAt: number }> {
  const part = text.slice(from, to)
  for (const pattern of html ? [DECLARATION, ATTRIBUTE] : [DECLARATION]) for (const { index, 1: name, 2: between, 3: value } of part.matchAll(pattern)) {
    const nameAt = from + index
    let options = () => cssOptions(name)
    if (pattern === DECLARATION) {
      if (!hasCssOptions(name, value)) continue
    } else {
      const before = text.slice(Math.max(0, nameAt - 2000), nameAt)
      const tag = /^<([\w-]+)/.exec(before.slice(before.lastIndexOf('<')))?.[1]
      const all = tag ? htmlOptions(tag.toLowerCase(), name.toLowerCase()) : []
      if (all.length < 2 || !all.includes(value)) continue
      options = () => all
    }
    yield { nameAt, start: nameAt + name.length + between.length, text: value, name, options }
  }
}

export function addOptions({ history, move }: App) {
  styleLists()
  style(css)
  const NAME = GROUPS.indexOf('property') + 1
  marking.mark = (text, from, to, colors, language) => {
    if (language === 'js' || language === 'md') return
    for (const { nameAt, start, text: { length } } of valuesIn(text, from, to, language === 'html')) {
      // Not in comments and texts.
      if (colors[nameAt - from] === NAME) for (let i = 0; i < length; i++) colors[start - from + i] |= 16 // OPTION of editor.ts.
    }
  }

  const sheet = document.querySelector<HTMLElement>('.code-sheet')!
  const mark = element('span', { className: 'choice', ariaHidden: 'true' })
  // Takes the focus, so that no on-screen keyboard opens. The browser closes it on a click elsewhere, and gives the focus back.
  const list = element('div', { className: 'code-suggestions options', role: 'listbox', popover: 'auto', tabIndex: 0 })
  let on: (Omit<Value, 'options'> & { options: string[]; area: HTMLTextAreaElement; first: string; source: string }) | undefined

  /** What is typed for a word, and when the last letter was. */
  let [typed, last] = ['', 0]
  let choosing = false

  const place = () => {
    const { area, start, text } = on!
    const piece = pieceAtCaret(area, '.option', start + 1)?.piece
    if (!piece) return
    const [box, root] = [piece.getClientRects()[0], area.parentElement!.getBoundingClientRect()]
    const row = parseFloat(getComputedStyle(area).lineHeight)
    mark.style.cssText = `left: ${box.left - root.left}px; top: ${Math.floor((box.top + box.height / 2 - root.top) / row)}lh`
    mark.textContent = text
  }
  const select = () => {
    const at = on!.options.indexOf(on!.text)
    ;[...list.children].forEach((option, i) => (option.ariaSelected = String(i === at)))
    list.setAttribute('aria-activedescendant', list.children[at].id)
    list.children[at].scrollIntoView({ block: 'nearest' })
  }
  /** At once, so that the result shows it. All of them together are one step to undo. */
  const choose = (text: string) => {
    if (!on) return
    const { area, start, text: before, source } = on
    if (area.readOnly || area.value !== source) return list.hidePopover()
    if (text === before) return
    splice(area, start, start + before.length, text)
    on.text = text
    on.source = area.value
    choosing = true
    area.dispatchEvent(new InputEvent('input'))
    choosing = false
    place()
    select()
  }
  const open = (area: HTMLTextAreaElement, { piece, start }: { piece: HTMLElement; start: number }, byKey = false) => {
    const text = piece.textContent
    // The line has it all, but for a tag or a value that began further up.
    const value = [...valuesIn(area.value, Math.max(0, start - 200), start + text.length + 50, area.closest('section')!.id === 'html')].find((v) => v.start === start)
    if (!value) return
    on = { ...value, options: value.options(), area, first: text, source: area.value }
    typed = '' // Not what was typed in another list just before.
    list.ariaLabel = `Options for ${on.name}`
    list.replaceChildren(...on.options.map((word, i) => element('div', { role: 'option', id: `option-${i}` }, word)))
    area.parentElement!.append(mark, list)
    place()
    history.hold(area)
    list.toggleAttribute('data-still', byKey)
    list.showPopover()
    growFrom(list, mark)
    list.focus({ preventScroll: true })
    select()
  }
  list.addEventListener('beforetoggle', (e) => {
    if ((e as ToggleEvent).newState !== 'closed' || !on) return
    const { area, source, text, first, name } = on
    on = undefined
    history.hold()
    if (area.value === source && text !== first) document.ariaNotify(`${name} ${text}`)
    mark.remove()
  })
  list.addEventListener('toggle', (e) => {
    // If nothing had the focus before, it would stay in here.
    if ((e as ToggleEvent).newState === 'closed') list.blur()
  })
  // An outside edit invalidates the saved range. Undo's input events do not bubble.
  sheet.addEventListener('input', (e) => {
    if (on && (e.target !== on.area || on.area.value !== on.source)) list.hidePopover()
  }, true)
  // The browser does not see a click in the result, which is a page of its own.
  list.addEventListener('blur', () => list.hidePopover())
  list.addEventListener('mousedown', (e) => e.preventDefault())
  list.addEventListener('click', (e) => {
    const index = [...list.children].indexOf(e.target as Element)
    if (index < 0 || !on) return
    choose(on.options[index])
    list.hidePopover()
  })
  list.addEventListener('keydown', (e) => {
    if (!on) return
    const action = historyKey(e)
    if (action) {
      e.preventDefault()
      move(action)
      list.hidePopover()
      return
    }
    if (e.ctrlKey || e.metaKey) return
    const { options, text, first } = on
    const at = options.indexOf(text)
    let letter: string | undefined
    if (e.key.length === 1 && e.key !== ' ') {
      typed = (e.timeStamp - last < 700 ? typed : '') + e.key.toLowerCase()
      last = e.timeStamp
      // The same letter again goes on to the next word with it.
      const same = typed === typed[0].repeat(typed.length)
      const from = same ? at + 1 : at
      letter = [...options.slice(from), ...options.slice(0, from)].find((o) => o.startsWith(same ? typed[0] : typed))
    }
    // With Alt too, which opened the list and may still be held. In a select, Alt ↑ would close it.
    const to = letter || options[({ ArrowDown: (at + 1) % options.length, ArrowUp: (at || options.length) - 1, Home: 0, End: options.length - 1, PageDown: Math.min(at + 10, options.length - 1), PageUp: Math.max(at - 10, 0) } as Record<string, number>)[e.key]]
    if (to) choose(to)
    else if (e.key === 'Escape') choose(first)
    else if (!/^(Enter|Tab| )$/.test(e.key)) return
    if (!to) list.hidePopover()
    e.preventDefault()
    e.stopPropagation()
  })

  // It ends the step of a knob, see knob.ts. Here the step goes on until the list closes.
  list.addEventListener('keyup', (e) => e.stopPropagation())

  // Undo, or any other edit, moves the text away under the list. Capture, because undo sends events that do not bubble.
  sheet.addEventListener('input', () => {
    if (!on || choosing) return
    on.text = on.first // Nothing was chosen.
    list.hidePopover()
  }, true)

  const areaOf = (e: Event) => (e.target as Element).matches('.code textarea') ? (e.target as HTMLTextAreaElement) : undefined
  // A finger wants the list, and not the keyboard, which would cover it.
  sheet.addEventListener('mousedown', (e) => {
    const area = areaOf(e)
    if (e.button || !area || !matchMedia('(pointer: coarse)').matches || !pieceAt(area, e, '.option')) return
    e.preventDefault()
    ;(document.activeElement as HTMLElement).blur()
  })
  sheet.addEventListener('click', (e) => {
    const area = areaOf(e)
    // Not after selecting some text.
    const found = area && (document.activeElement !== area || area.selectionStart === area.selectionEnd) && pieceAt(area, e, '.option')
    if (found) open(area, found)
  })
  // Before the editor's own handlers, and after those of the knobs.
  sheet.addEventListener('keydown', (e) => {
    const area = areaOf(e)
    if (!area || !e.altKey || e.ctrlKey || e.metaKey || !/^Arrow(Up|Down)$/.test(e.key) || e.defaultPrevented || area.readOnly || area.selectionStart !== area.selectionEnd) return
    const found = pieceAtCaret(area, '.option')
    if (!found) return
    e.preventDefault()
    open(area, found, true)
  }, true)
}
