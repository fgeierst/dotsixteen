import { getLanguageService, TextDocument } from 'vscode-html-languageservice'

const service = getLanguageService()
let version = 0
export const ready = Promise.resolve()
export const run = (text, offset) => {
  const doc = TextDocument.create('a.html', 'html', ++version, text)
  return service.doComplete(doc, doc.positionAt(offset), service.parseHTMLDocument(doc)).items
}
