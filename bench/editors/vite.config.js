import { readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
// MicroLighter loads grammars by a computed name, which bundlers cannot follow: point it at the three we use.
const grammars = { name: 'microlighter-grammars', transform: (code, id) => id.includes('grammar-dependencies') && code.replace(/language => import\(`[^`]*`\)/, "language => ({ html: () => import('microlighter/grammars/html.js'), css: () => import('microlighter/grammars/css.js'), javascript: () => import('microlighter/grammars/javascript.js'), json: () => import('microlighter/grammars/json.js') })[language]()") }
export default defineConfig({
  plugins: [grammars],
  build: { target: 'esnext', modulePreload: { polyfill: false }, chunkSizeWarningLimit: 1e5, rollupOptions: { input: readdirSync('.').filter((f) => f.endsWith('.html')) } },
  worker: { format: 'es' },
})
