import { getCSSLanguageService, TextDocument } from 'vscode-css-languageservice'

const service = getCSSLanguageService()
let version = 0
export const ready = Promise.resolve()
export const run = (text, offset) => {
  const doc = TextDocument.create('a.css', 'css', ++version, text)
  return service.doComplete(doc, doc.positionAt(offset), service.parseStylesheet(doc)).items
}
