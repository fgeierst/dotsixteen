// Builds <dot-sixteen> for other pages, and the page that an <iframe> can show, into dist/embed.
// Apart from the app, whose entry goes into its page and can share no file with another.
import { defineConfig } from 'vite'
import { licenses, names, noPreload, reducedGrammars, TARGET, types } from './packages/dot/build/plugins.ts'

export default defineConfig({
  root: 'apps/dotsixteen/embed',
  base: './',
  publicDir: false,
  plugins: [noPreload(), names(), types(), reducedGrammars(), licenses()],
  build: {
    outDir: '../../../dist/embed',
    emptyOutDir: true,
    target: TARGET,
    modulePreload: false,
    rolldownOptions: {
      input: { index: 'apps/dotsixteen/embed/index.html', 'dot-sixteen': 'packages/dot/src/dot-sixteen.ts' },
      // So that <dot-sixteen> is one file, and not a small one that then loads the real one.
      preserveEntrySignatures: 'allow-extension',
      // Pages link to this one, so its name stays the same.
      output: { entryFileNames: (chunk) => (chunk.name === 'dot-sixteen' ? '[name].js' : 'assets/[name]-[hash].js') },
    },
  },
  worker: { format: 'es', plugins: () => [types()] },
})
