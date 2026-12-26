// What Vite needs to build the code of this package, for whoever uses it from source.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import * as grammars from '../src/editor/grammars.ts'
import { makeAbbreviations } from './abbreviations.ts'
import { makeTypes } from './types.ts'

const MODULES = fileURLToPath(new URL('../../../node_modules', import.meta.url))
// These are CommonJS, and Node does not see all their exports with `import`.
const require = createRequire(import.meta.url)
const cssData: typeof import('vscode-css-languageservice') = require('vscode-css-languageservice')
const htmlData: typeof import('vscode-html-languageservice') = require('vscode-html-languageservice')

/** The licenses of what goes into the build, which have to come along with it. */
export const licenses = (...packages: string[]): Plugin => ({
  name: 'licenses',
  generateBundle() {
    const names = readFileSync(new URL('../src/editor/LICENSE-vscode-languageservices', import.meta.url), 'utf8')
    const others = ['acorn', 'emmet', 'js-beautify', 'microlighter', ...packages].map((name) => `${name}\n\n${readFileSync(join(MODULES, name, 'LICENSE'), 'utf8')}`)
    const dotsixteen = readFileSync(new URL('../../../LICENSE', import.meta.url), 'utf8')
    this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: [`dotsixteen\n\n${dotsixteen}`, ...others, names, 'The types of the browser are made from the lib files of TypeScript, (c) Microsoft Corporation, Apache-2.0: https://www.apache.org/licenses/LICENSE-2.0'].join(`\n${'-'.repeat(72)}\n\n`) })
  },
})

export const TARGET = ['chrome150', 'firefox150', 'safari26.5']

/**
 * Vite wraps every import() to preload what it needs. Ours need nothing, so leave the helper out.
 * Only the entry may use import(): with a second user the helper becomes a file of its own, and the entry no longer fits in the page.
 */
export const noPreload = (): Plugin => ({
  name: 'no-preload',
  enforce: 'pre',
  load: { order: 'pre', handler: (id) => (id === '\0vite/preload-helper.js' ? 'export const __vitePreload = (load) => load()' : null) },
})

/** Tags and attributes that the data still lists, but nobody should start using. */
const OBSOLETE = /^(rb|param|fencedframe|selectedcontent|align|alink|archive|axis|background|bgcolor|border|classid|clear|codebase|codetype|compact|contextmenu|declare|dropzone|importance|intrinsicsize|manifest|mediagroup|moz-opaque|noshade|nowrap|profile|scheme|scoped|seamless|standby|typemustmatch|version|vlink|(bottom|left|right|top)margin)$/

/** Properties whose values the browser cannot tell from others: it takes any name, or they belong to an at-rule. In `font`, few stand alone. */
const LISTED = /^(font|font-family|will-change|transition(-property)?|animation(-name)?|counter-(reset|increment)|list-style(-type)?|grid-(area|row|column).*|font-display|inherits|navigation|range|src|system)$/
/** Alone, these are no value, but they are part of one. */
const PART = /^(safe|unsafe|inset|fill|mandatory|proximity|min-content|max-content)$/

/**
 * The names and values of HTML and CSS that no browser API lists, as `virtual:names`.
 * From the data of VS Code's language services, without their code and descriptions:
 * 7 kB instead of 274. See docs/PERFORMANCE.md.
 */
export const names = (): Plugin => ({
  name: 'names',
  resolveId: (id) => (id === 'virtual:names' ? '\0names' : null),
  load(id) {
    if (id !== '\0names') return null
    // `on…` is left to the browser, which does list those.
    const join = (list: { name: string }[]) => [...new Set(list.map((l) => l.name))].filter((n) => !OBSOLETE.test(n) && !/^on|\s/.test(n)).join(' ')
    const html = htmlData.getDefaultHTMLDataProvider()
    const common = html.provideAttributes('any-tag')
    const tags: Record<string, string> = { svg: 'height viewBox width xmlns' }
    const attributeValues: Record<string, string> = {}
    for (const { name: tag, attributes } of html.provideTags()) {
      if (OBSOLETE.test(tag)) continue
      tags[tag] = join(attributes)
      for (const { name } of [...attributes, ...common]) {
        const list = join(html.provideValues(tag, name))
        // The first tag speaks for all; the others only where they differ.
        if (list && (attributeValues[name] ??= list) !== list) attributeValues[`${tag} ${name}`] = list
      }
    }

    const css = cssData.getDefaultCSSDataProvider()
    const own = <T extends { name: string }>(list: T[]) => list.filter((l) => !/^\W*-/.test(l.name))
    const properties = own(css.provideProperties())
    const service = cssData.getCSSLanguageService()
    const sample = cssData.TextDocument.create('a.css', 'css', 1, 'a { color:  }')
    const colors = service.doComplete(sample, { line: 0, character: 11 }, service.parseStylesheet(sample)).items
      .filter((i) => /^[a-z][a-z-]*$/i.test(i.label) && !/^(inherit|initial|unset)$/.test(i.label))
      // Functions come as snippets.
      .map((i) => ({ name: i.insertTextFormat === cssData.InsertTextFormat.Snippet ? `${i.label}()` : i.label }))
    const words = new Set<string>()
    const propertyValues: Record<string, string> = {}
    for (const { name: property, values = [] } of properties) {
      // Fonts come as whole lists: `Arial, Helvetica, sans-serif`.
      const all = values.flatMap((v) => v.name.split(/,\s*/)).filter((name) => /^[a-z][\w-]*(\(\))?$/i.test(name))
      // Without its arguments, the browser takes no function.
      const listed = all.filter((name) => LISTED.test(property) || PART.test(name) || name.endsWith('()'))
      if (listed.length) propertyValues[property] = [...new Set(listed)].join(' ')
      for (const name of all) if (!listed.includes(name)) words.add(name)
    }
    words.delete('inherit') // Any property can have it.
    const data = {
      tags,
      attributes: join(common),
      attributeValues,
      words: [...words].join(' '),
      propertyValues,
      colors: join(colors),
      atRules: join(own(css.provideAtDirectives()).map((r) => ({ name: r.name.slice(1) }))),
      pseudoClasses: join(own(css.providePseudoClasses()).map((c) => ({ name: c.name.slice(1) }))),
      pseudoElements: join(own(css.providePseudoElements()).map((e) => ({ name: e.name.slice(2) }))),
    }
    return Object.entries(data).map(([name, value]) => `export const ${name} = ${JSON.stringify(value)}`).join('\n')
  },
})

/** What the browser's own types are, as `virtual:types`, for the suggestions in JS. */
export const types = (): Plugin => ({
  name: 'types',
  resolveId: (id) => (id === 'virtual:types' ? '\0types' : null),
  load: (id) => (id === '\0types' ? `/*! From the lib files of TypeScript, (c) Microsoft Corporation, Apache-2.0 */\nexport default ${JSON.stringify(makeTypes())}` : null),
})

/** The abbreviations of Emmet, as `virtual:abbreviations`. */
export const abbreviations = (): Plugin => ({
  name: 'abbreviations',
  resolveId: (id) => (id === 'virtual:abbreviations' ? '\0abbreviations' : null),
  load: (id) => (id === '\0abbreviations' ? `export default ${JSON.stringify(makeAbbreviations())}` : null),
})

/** Runs grammars.ts now, so that the app gets what that makes, and not the grammars that it starts from. */
export const reducedGrammars = (): Plugin => ({
  name: 'reduced-grammars',
  load: (id) => (id.endsWith('/src/editor/grammars.ts') ? Object.entries(grammars).map(([name, value]) => `export const ${name} = ${JSON.stringify(value)}`).join('\n') : null),
})
