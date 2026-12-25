// Builds the app. For <dot-sixteen> and the page for embedding see vite.embed.config.ts.
import solid from '@solidjs/vite-plugin'
import { defineConfig, type Plugin } from 'vite'
import { SCOPE, SITE } from './apps/dotsixteen/src/core/site.ts'
import { licenses, names, noPreload, reducedGrammars, TARGET, types } from './packages/dot/build/plugins.ts'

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

/** Tells the servers of accounts who asks for a login. Its address is the name of the app there. */
const clientMetadata = (): Plugin => ({
  name: 'client-metadata',
  generateBundle() {
    const metadata = {
      client_id: `${SITE}/client-metadata.json`,
      client_name: 'dotsixteen',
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
  root: 'apps/dotsixteen',
  plugins: [clientMetadata(), noPreload(), names(), types(), reducedGrammars(), licenses('solid-js', '@solidjs/web', '@solidjs/signals'), solid({ solid: { delegateEvents: false } }), process.env.NO_INLINE ? null : inlineEntry()],
  build: { outDir: '../../dist', emptyOutDir: true, target: TARGET, modulePreload: { polyfill: false } },
  worker: { format: 'es', plugins: () => [types()] },
})
