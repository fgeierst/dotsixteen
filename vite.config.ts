import { fileURLToPath } from 'node:url'
import solid from '@solidjs/vite-plugin'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, type Plugin } from 'vite'

/** Which UI to build. Both share src/core and render the same DOM; see docs/PERFORMANCE.md. */
const ui = process.env.SHELL_UI ?? 'solid'
const shell = { solid: './src/solid/index.tsx', svelte: './src/svelte/index.ts' }[ui]
if (!shell) throw new Error(`SHELL_UI must be solid or svelte, not ${ui}`)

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
        if (js?.type !== 'chunk' || js.imports.length) return tag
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

/** Vite wraps every import() to preload what it needs. Ours need nothing, so leave the helper out. */
const noPreload = (): Plugin => ({
  name: 'no-preload',
  enforce: 'pre',
  load: { order: 'pre', handler: (id) => (id === '\0vite/preload-helper.js' ? 'export const __vitePreload = (load) => load()' : null) },
})

export default defineConfig({
  plugins: [noPreload(), ui === 'solid' ? solid() : svelte(), process.env.NO_INLINE ? null : inlineEntry()],
  resolve: { alias: { '#shell': fileURLToPath(new URL(shell, import.meta.url)) } },
  build: { target: ['chrome150', 'firefox150', 'safari26.5'], modulePreload: { polyfill: false } },
  worker: { format: 'es' },
})
