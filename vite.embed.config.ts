// Builds <dot-sixteen> for other pages, and the page that an <iframe> can show, into dist/embed.
// Apart from the app, whose entry goes into its page and can share no file with another.
import { defineConfig } from 'vite'
import { abbreviations, licenses, names, noPreload, TARGET, types } from './packages/dot/build/plugins.ts'

export default defineConfig({
  root: 'apps/dotsixteen/embed',
  base: './',
  publicDir: false,
  plugins: [noPreload(), names(), abbreviations(), types(), licenses()],
  build: {
    outDir: '../../../dist/embed',
    emptyOutDir: true,
    target: TARGET,
    modulePreload: false,
    rolldownOptions: {
      input: { index: 'apps/dotsixteen/embed/index.html', 'dot-sixteen': 'packages/dot/src/dot-sixteen.ts' },
      // The page shares code with the element. Export that too, or the element would become a small file that imports a second one.
      preserveEntrySignatures: 'allow-extension',
      // Pages link to this one, so its name stays the same.
      // So do the names that it exports, also for a page of the version before.
      output: { minifyInternalExports: false, entryFileNames: (chunk) => (chunk.name === 'dot-sixteen' ? '[name].js' : 'assets/[name]-[hash].js') },
    },
  },
  worker: { format: 'es', plugins: () => [types()] },
})
