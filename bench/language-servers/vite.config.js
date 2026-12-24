import { defineConfig } from 'vite'
export default defineConfig({
  build: { target: 'chrome150', modulePreload: { polyfill: false }, chunkSizeWarningLimit: 1e5 },
  worker: { format: 'es' },
  define: { 'process.env.NODE_ENV': '"production"' },
})
