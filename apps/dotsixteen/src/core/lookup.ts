// Which page of MDN is about the word at the caret. It asks the browser what the word is, so there is no list to keep.
// A name that MDN has moved is fine: it sends us on to the new one.
import type { Field } from '@dotsixteen/dot/dot'

export type Word = { word: string; slug: string }

const JS = 'Web/JavaScript/Reference'
const CSS_PAGES = 'Web/CSS/Reference'
const HTML = 'Web/HTML/Reference'

/** Objects that belong to the language. The others are Web APIs. */
const LANGUAGE = new Set('AggregateError Array ArrayBuffer AsyncFunction Atomics BigInt BigInt64Array BigUint64Array Boolean DataView Date Error EvalError FinalizationRegistry Float16Array Float32Array Float64Array Function Infinity Int16Array Int32Array Int8Array Intl Iterator JSON Map Math NaN Number Object Promise Proxy RangeError ReferenceError Reflect RegExp Set SharedArrayBuffer String Symbol SyntaxError Temporal TypeError URIError Uint16Array Uint32Array Uint8Array Uint8ClampedArray WeakMap WeakRef WeakSet decodeURI decodeURIComponent encodeURI encodeURIComponent eval globalThis isFinite isNaN parseFloat parseInt undefined'.split(' '))
const STATEMENTS: Record<string, string> = { if: 'if...else', else: 'if...else', try: 'try...catch', catch: 'try...catch', finally: 'try...catch', do: 'do...while', case: 'switch', default: 'switch', async: 'async_function', of: 'for...of' }
for (const word of 'break class const continue debugger export for function import let return switch throw var while'.split(' ')) STATEMENTS[word] = word
const OPERATORS = new Set('await delete in instanceof new null super this typeof void yield'.split(' '))
/** What a name before the dot stands for, where many objects have a member of that name. */
const USUAL: Record<string, string> = { classList: 'DOMTokenList', style: 'CSSStyleDeclaration', ctx: 'CanvasRenderingContext2D', context: 'CanvasRenderingContext2D' }
/** Whose members to look through, the most common first. */
const OWNERS = 'Array String Promise HTMLInputElement HTMLDialogElement HTMLVideoElement HTMLCanvasElement HTMLFormElement HTMLTemplateElement SVGElement Document KeyboardEvent PointerEvent InputEvent Response Map Set Number RegExp Date CanvasRenderingContext2D DOMTokenList DOMRect URL URLSearchParams FormData Animation IntersectionObserver AudioContext Function Object'.split(' ')

/** Functions of CSS that MDN keeps in folders. */
const FOLDERS: [string, RegExp][] = [
  ['gradient/', /gradient$/],
  ['transform-function/', /^(rotate|scale|translate|skew|matrix|perspective)/],
  ['filter-function/', /^(drop-shadow|blur|grayscale|brightness|invert|hue-rotate|contrast|saturate|sepia|opacity)$/],
  ['color_value/', /^(light-dark|color(-mix)?|contrast-color|alpha|rgb|hsl|hwb|(ok)?l(ab|ch)|device-cmyk)$/],
  ['easing-function/', /^(cubic-bezier|linear|steps)$/],
  ['basic-shape/', /^(shape|polygon|circle|rect|ellipse|inset|path|xywh)$/],
  ['image/', /^(image|image-set|paint)$/],
]
function functionPage(name: string) {
  const known = name.replace(/^(rgb|hsl)a$/, '$1')
  return `${CSS_PAGES}/Values/${FOLDERS.find(([, names]) => names.test(known))?.[0] ?? ''}${known}${/^(url|fit-content)$/.test(known) ? '_function' : ''}`
}

const isElement = (name: string) => /^[a-z][a-z\d]*$/.test(name) && !(document.createElement(name) instanceof HTMLUnknownElement)
const elementPage = (name: string) => `${HTML}/Elements/${/^h[1-6]$/.test(name) ? 'Heading_Elements' : name}`
const isProperty = (name: string) => CSS.supports(name, 'initial')

/** The object that has the member itself, up the chain. */
const ownerOf = (object: object, name: string) => {
  for (let o: object | null = object; o; o = Object.getPrototypeOf(o)) if (Object.hasOwn(o, name)) return (o.constructor as Function | undefined)?.name
}
const memberPage = (owner: string, name: string) => `${LANGUAGE.has(owner) ? `${JS}/Global_Objects` : 'Web/API'}/${owner}/${name}`

function inJs(word: string, before: string): string | undefined {
  const scope = globalThis as unknown as Record<string, unknown>
  const [, object] = /([\w$]+|[)\]'"`}])\s*\??\.\s*$/.exec(before) ?? []
  if (!object) {
    if (Object.hasOwn(STATEMENTS, word)) return `${JS}/Statements/${STATEMENTS[word]}`
    if (OPERATORS.has(word)) return `${JS}/Operators/${word}`
    if (LANGUAGE.has(word)) return `${JS}/Global_Objects/${word}`
    // Not what an id in our own page puts there, which is further up the chain.
    if (Object.hasOwn(globalThis, word)) return /^[A-Z]|^console$/.test(word) ? `Web/API/${word}` : `Web/API/Window/${word}`
    return word in EventTarget.prototype && !(word in Object.prototype) ? `Web/API/EventTarget/${word}` : undefined
  }
  const usual = Object.hasOwn(USUAL, object) ? USUAL[object] : ''
  const known = Object.hasOwn(globalThis, object) ? scope[object] : undefined
  if (known && /^(function|object)$/.test(typeof known) && word in (known as object)) {
    if (typeof known === 'function' || LANGUAGE.has(object) || object === 'console') return memberPage(object, word)
    const owner = ownerOf(known as object, word)
    return owner && memberPage(owner, word)
  }
  for (const name of usual ? [usual] : OWNERS) {
    const { prototype } = (scope[name] ?? {}) as { prototype?: object }
    const owner = prototype && word in prototype && ownerOf(prototype, word)
    if (owner) return memberPage(owner, word)
  }
}

function inCss(word: string, before: string, after: string): string | undefined {
  if (before.endsWith('@')) return `${CSS_PAGES}/At-rules/@${word}`
  const colons = /:*$/.exec(before)![0]
  if (colons && ['', '(a)', '(1)', '(en)'].some((s) => CSS.supports(`selector(${colons}${word}${s})`))) return `${CSS_PAGES}/Selectors/${colons}${word}`
  if (word.startsWith('--')) return `${CSS_PAGES}/Properties/--*`
  if (after.startsWith('(')) return functionPage(word)
  if (/^\s*:/.test(after) && isProperty(word)) return `${CSS_PAGES}/Properties/${word}`
  if (!/[.#]$/.test(before) && isElement(word)) return elementPage(word)
  return isProperty(word) ? `${CSS_PAGES}/Properties/${word}` : undefined
}

function inHtml(word: string, before: string): string | undefined {
  if (/<\/?$/.test(before)) {
    if (isElement(word)) return elementPage(word)
    return document.createElementNS('http://www.w3.org/2000/svg', word).constructor === SVGElement ? undefined : `Web/SVG/Reference/Element/${word}`
  }
  // An attribute, and not inside of its value.
  const [, tag] = /<([a-z][a-z\d]*)(?:\s+[^\s"'<>=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*\s+$/i.exec(before) ?? []
  if (!tag) return
  if (word.startsWith('data-')) return `${HTML}/Global_attributes/data-*`
  if (word.startsWith('aria-')) return `Web/Accessibility/ARIA/Reference/Attributes/${word}`
  const everywhere = document.createElement('div')
  for (const name in everywhere) if (name.toLowerCase() === word && !word.startsWith('on')) return `${HTML}/Global_attributes/${word}`
  if (word === 'class') return `${HTML}/Global_attributes/class`
  return isElement(tag) ? `${elementPage(tag)}#${word}` : undefined
}

/** The property whose value the caret is in: its page says what the values mean. */
function declared(before: string): Word | undefined {
  const [, word] = /(?:^|[;{}])\s*([\w-]+)\s*:[^;{}]*$/.exec(before.replace(/\/\*.*?\*\//gs, '')) ?? []
  return word && isProperty(word) ? { word, slug: `${CSS_PAGES}/Properties/${word}` } : undefined
}

/** The word around the caret, if MDN should have a page about it. */
export function lookUp(field: Field, code: string, at: number): Word | undefined {
  const letters = field === 'js' ? /[\w$]/ : /[\w-]/
  let [start, end] = [at, at]
  while (start && letters.test(code[start - 1])) start--
  while (end < code.length && letters.test(code[end])) end++
  const word = code.slice(start, end)
  const [before, after] = [code.slice(0, start), code.slice(end)]
  try {
    const isFunction = after.startsWith('(') || word.startsWith('--')
    const property = field === 'css' && !isFunction && declared(before)
    if (property) return property
    if (!/^-*[a-z_$]/i.test(word)) return
    const slug = field === 'js' ? inJs(word, before) : field === 'css' ? inCss(word, before, after) : field === 'html' ? inHtml(word, before) : undefined
    return slug ? { word, slug } : undefined
  } catch {} // Not a name that the browser takes.
}
