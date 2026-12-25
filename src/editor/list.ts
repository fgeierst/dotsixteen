// What the suggestions and the lists of options share.
import css from './complete.css?inline'

/** From a table of `virtual:names`. Not `table[name]`: names are typed, and may be `constructor`. */
export const from = (table: Record<string, string>, name: string) => (Object.hasOwn(table, name) ? table[name].split(' ') : [])

const sheet = new CSSStyleSheet()
sheet.replaceSync(css)
export const styleLists = () => {
  if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets.push(sheet)
}
