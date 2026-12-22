import { fileURLToPath } from 'node:url'
import solid from '@solidjs/vite-plugin'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, type Plugin } from 'vite'

/** Which UI to build. Both share src/core and render the same DOM; see docs/PERFORMANCE.md. */
const ui = process.env.SHELL_UI ?? 'svelte'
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
        return `<script type="module">${js.code.replace(/<(\/script|!--)/gi, '\\x3C$1')}</script>`
      })
  },
})

export default defineConfig({
  plugins: [ui === 'solid' ? solid() : svelte(), process.env.NO_INLINE ? null : inlineEntry()],
  resolve: { alias: { '#shell': fileURLToPath(new URL(shell, import.meta.url)) } },
  build: { target: 'es2023', modulePreload: { polyfill: false } },
  worker: { format: 'es' },
})
