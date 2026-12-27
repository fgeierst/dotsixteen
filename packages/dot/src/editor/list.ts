// What the suggestions and the lists of options share.
import * as names from 'virtual:names'
import css from './complete.css?inline'

/** From a table of `virtual:names`. Not `table[name]`: names are typed, and may be `constructor`. */
export const from = (table: Record<string, string>, name: string) => (Object.hasOwn(table, name) ? table[name].split(' ') : [])

const words = names.words.split(' ')
/** For `animation-name` and the like the browser takes any word. */
export const takesAnyName = (property: string) => CSS.supports(property, 'x')
/** Of the words that some property has, those that this one can have. */
export function* valuesOf(property: string) {
  yield* from(names.propertyValues, property)
  if (!takesAnyName(property)) for (const word of words) if (CSS.supports(property, word)) yield word
}
/** Whether it is one of them, without asking the browser about all. */
export const isValue = (property: string, value: string) =>
  from(names.propertyValues, property).includes(value) || words.includes(value) && !takesAnyName(property) && CSS.supports(property, value)

const sheet = new CSSStyleSheet()
sheet.replaceSync(css)
/** `root`: where the lists are, which may be a shadow root. */
export const styleLists = (root: Document | ShadowRoot = document) => {
  if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets.push(sheet)
}
