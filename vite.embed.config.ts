// Builds <dot-five> for other pages, and the page that an <iframe> can show, into dist/embed.
// Apart from the app, whose entry goes into its page and can share no file with another.
import { defineConfig } from 'vite'
import { licenses, names, noPreload, TARGET, types } from './packages/dot/build/plugins.ts'

export default defineConfig({
  root: 'apps/dotfive/embed',
  base: './',
  publicDir: false,
  plugins: [noPreload(), names(), types(), licenses()],
  build: {
    outDir: '../../../dist/embed',
    emptyOutDir: true,
    target: TARGET,
    modulePreload: false,
    rolldownOptions: {
      input: { index: 'apps/dotfive/embed/index.html', 'dot-five': 'packages/dot/src/dot-five.ts' },
      preserveEntrySignatures: 'exports-only',
      // Pages link to this one, so its name stays the same.
      output: { entryFileNames: (chunk) => (chunk.name === 'dot-five' ? '[name].js' : 'assets/[name]-[hash].js') },
    },
  },
  worker: { format: 'es', plugins: () => [types()] },
})
