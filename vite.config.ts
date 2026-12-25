import { createRequire } from 'node:module'
import solid from '@solidjs/vite-plugin'
import { defineConfig, type Plugin } from 'vite'
import { makeTypes } from './build/types.ts'
import { SCOPE, SITE } from './src/core/site.ts'

// These are CommonJS, and Node does not see all their exports with `import`.
const require = createRequire(import.meta.url)
const cssData: typeof import('vscode-css-languageservice') = require('vscode-css-languageservice')
const htmlData: typeof import('vscode-html-languageservice') = require('vscode-html-languageservice')

/** Put the entry JS and CSS into index.html: one request instead of a chain of two. */
const inlineEntry = (): Plugin => ({
  name: 'inline-entry',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html']
    if (page?.type !== 'asset') return
    page.source = String(page.source)
      .replace(/>\s+</g, '><')
      // Next to the logo, which has the same shapes: gzip only looks back 32 KB.
      .replace(/(<link rel="icon" href="[^"]*"[^>]*>)(.*)(?=<\/head>)/s, '$2$1')
      .replace(/<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/g, (tag, file) => {
        const css = bundle[file]
        if (css?.type !== 'asset') return tag
        delete bundle[file]
        return `<style>${css.source}</style>`
      })
      .replace(/<script type="module"[^>]*src="\/([^"]+)"[^>]*><\/script>/g, (tag, file) => {
        const js = bundle[file]
        if (js?.type !== 'chunk') return tag
        if (js.imports.length) throw new Error(`The entry needs ${js.imports}, so it cannot go into the page`)
        delete bundle[file]
        // Lazy chunks are named relative to the entry, which now lives in the page.
        const code = js.dynamicImports.reduce((c, f) => c.replaceAll(`./${f.split('/').at(-1)}`, `/${f}`), js.code)
          // Vite fills this in later, but only in chunks that still exist. Ours have nothing to preload.
          .replace(/__VITE_PRELOAD__\w*/g, 'void 0')
          // Written like the favicon, so that they compress together.
          .replace(/data:image\/svg\+xml,[^"`]*/g, (svg) => svg.replace(/%(20|3c|3e)/gi, decodeURIComponent))
        return `<script type="module">${code.replace(/<(\/script|!--)/gi, '\\x3C$1')}</script>`
      })
  },
})

/**
 * Vite wraps every import() to preload what it needs. Ours need nothing, so leave the helper out.
 * Only the entry may use import(): with a second user the helper becomes a file of its own, and the entry no longer fits in the page.
 */
const noPreload = (): Plugin => ({
  name: 'no-preload',
  enforce: 'pre',
  load: { order: 'pre', handler: (id) => (id === '\0vite/preload-helper.js' ? 'export const __vitePreload = (load) => load()' : null) },
})

/** Tags and attributes that the data still lists, but nobody should start using. */
const OBSOLETE = /^(rb|param|fencedframe|selectedcontent|align|alink|archive|axis|background|bgcolor|border|classid|clear|codebase|codetype|compact|contextmenu|declare|dropzone|importance|intrinsicsize|manifest|mediagroup|moz-opaque|noshade|nowrap|profile|scheme|scoped|seamless|standby|typemustmatch|version|vlink|(bottom|left|right|top)margin)$/

/**
 * The names and values of HTML and CSS that no browser API lists, as `virtual:names`.
 * From the data of VS Code's language services, without their code and descriptions:
 * 9 kB instead of 274. See docs/PERFORMANCE.md.
 */
const names = (): Plugin => ({
  name: 'names',
  resolveId: (id) => (id === 'virtual:names' ? '\0names' : null),
  load(id) {
    if (id !== '\0names') return null
    // `on…` is left to the browser, which does list those.
    const join = (list: { name: string }[]) => [...new Set(list.map((l) => l.name))].filter((n) => !OBSOLETE.test(n) && !/^on|\s/.test(n)).join(' ')
    const html = htmlData.getDefaultHTMLDataProvider()
    const common = html.provideAttributes('any-tag')
    const tags: Record<string, string> = { svg: 'height viewBox width xmlns' }
    const values: Record<string, string> = {}
    for (const { name: tag, attributes } of html.provideTags()) {
      if (OBSOLETE.test(tag)) continue
      tags[tag] = join(attributes)
      for (const { name } of [...attributes, ...common]) {
        const list = join(html.provideValues(tag, name))
        // The first tag speaks for all; the others only where they differ.
        if (list && (values[name] ??= list) !== list) values[`${tag} ${name}`] = list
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
    const data = {
      tags,
      attributes: join(common),
      attributeValues: values,
      propertyValues: Object.fromEntries(properties.flatMap((p) => {
        // Fonts come as whole lists: `Arial, Helvetica, sans-serif`.
        const words = (p.values ?? []).flatMap((v) => v.name.split(/,\s*/)).map((name) => ({ name }))
        const list = join(words.filter((w) => /^[a-z][\w-]*(\(\))?$/i.test(w.name)))
        return list ? [[p.name, list]] : []
      })),
      colorProperties: join(properties.filter((p) => p.restrictions?.includes('color'))),
      colors: join(colors),
      atRules: join(own(css.provideAtDirectives()).map((r) => ({ name: r.name.slice(1) }))),
      pseudoClasses: join(own(css.providePseudoClasses()).map((c) => ({ name: c.name.slice(1) }))),
      pseudoElements: join(own(css.providePseudoElements()).map((e) => ({ name: e.name.slice(2) }))),
    }
    return Object.entries(data).map(([name, value]) => `export const ${name} = ${JSON.stringify(value)}`).join('\n')
  },
})

/** What the browser's own types are, as `virtual:types`, for the suggestions in JS. */
const types = (): Plugin => ({
  name: 'types',
  resolveId: (id) => (id === 'virtual:types' ? '\0types' : null),
  load: (id) => (id === '\0types' ? `/*! From the lib files of TypeScript, (c) Microsoft Corporation, Apache-2.0 */\nexport default ${JSON.stringify(makeTypes())}` : null),
})

/** Tells the servers of accounts who asks for a login. Its address is the name of the app there. */
const clientMetadata = (): Plugin => ({
  name: 'client-metadata',
  generateBundle() {
    const metadata = {
      client_id: `${SITE}/client-metadata.json`,
      client_name: 'dotfivepen',
      client_uri: SITE,
      redirect_uris: [`${SITE}/`],
      scope: SCOPE,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      application_type: 'web',
      dpop_bound_access_tokens: true,
    }
    this.emitFile({ type: 'asset', fileName: 'client-metadata.json', source: JSON.stringify(metadata, null, 2) })
  },
})

export default defineConfig({
  plugins: [clientMetadata(), noPreload(), names(), types(), solid(), process.env.NO_INLINE ? null : inlineEntry()],
  build: { target: ['chrome150', 'firefox150', 'safari26.5'], modulePreload: { polyfill: false } },
  worker: { format: 'es', plugins: () => [types()] },
})
