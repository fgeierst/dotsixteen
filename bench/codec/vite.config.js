import { defineConfig } from 'vite'
export default defineConfig({ worker: { format: 'es' }, build: { rollupOptions: { input: ['index.html', 'worker.html'] }, target: 'esnext', modulePreload: { polyfill: false } }, server: { fs: { strict: false } } })
