// Builds the app. For <dot-sixteen> and the page for embedding see vite.embed.config.ts.
import { createHash } from 'node:crypto'
import { defineConfig, loadEnv, minifySync, type Plugin, type Rolldown } from 'vite'
import { SCOPE, SITE } from './apps/dotsixteen/src/core/site.ts'
import { dot, licenses } from './packages/dot/build/plugins.ts'
import pkg from './package.json' with { type: 'json' }

/**
 * What loads later may import from the entry like from any file. But in the page the entry has no address, and as a file it
 * would run twice. So it leaves its exports in a global, and the imports become reads of that. They are copies: export no `let`.
 */
function shareEntry(entry: Rolldown.OutputChunk, files: (Rolldown.OutputChunk | Rolldown.OutputAsset)[]) {
  const name = entry.fileName.split('/').at(-1)!
  entry.code = entry.code.replace(/export\s*\{([^}]*)\};?\s*$/, (_, names) => `globalThis.entry={${names.replace(/([\w$]+) as ([\w$]+)/g, '$2:$1')}};`)
  for (const file of files) {
    if (file.type !== 'chunk' || !file.imports.includes(entry.fileName)) continue
    file.code = file.code.replace(/import\s*\{([^}]*)\}\s*from\s*"\.\/([^"]+)"/g, (all, names, from) => from === name ? `const{${names.replaceAll(' as ', ':')}}=globalThis.entry` : all)
    if (file.code.includes(name)) throw new Error(`${file.fileName} still imports the entry, which is in the page`)
  }
}

/** Put the entry JS and CSS into index.html: one request instead of a chain of two. */
const inlineEntry = (): Plugin => ({
  name: 'inline-entry',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html']
    if (page?.type !== 'asset') return
    page.source = String(page.source)
      .replace(/<!--.*?-->/gs, '')
      .replace(/>\s+</g, '><')
      .replace(/(?<=<script>).*?(?=<\/script>)/gs, (code) => minifySync('page.js', code).code)
      // Vite puts it into the head. At the end, the browser shows the page while this is still on its way.
      .replace(/(<script type="module".*?<\/script>)(.*)(?=<\/body>)/s, '$2$1')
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
        shareEntry(js, Object.values(bundle))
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

/** Tells the service worker what to keep. Runs after the entry has gone into the page. */
const offlineFiles = (): Plugin => ({
  name: 'offline-files',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html']
    const worker = bundle['sw.js']
    if (page?.type !== 'asset' || worker?.type !== 'chunk') throw new Error('No page, or no service worker')
    if (worker.imports.length || worker.exports.length) throw new Error('The service worker has to be one file')
    const files = Object.keys(bundle).filter((f) => f.startsWith('assets/')).map((f) => `/${f}`).sort()
    // Browsers look for a new version by comparing this file, so it has to change with the page.
    const version = createHash('sha256').update(page.source).digest('hex').slice(0, 16)
    // The service worker looks for it there, so that it never keeps a page with the files of another version.
    page.source = String(page.source).replace('</head>', `<meta name="version" content="${version}"></head>`)
    if (!page.source.includes(version)) throw new Error('The page has no place for its version')
    worker.code = `// ${version}\n${worker.code.replaceAll('__FILES__', JSON.stringify(files)).replaceAll('__VERSION__', JSON.stringify(version))}`
  },
})

/** Tells the servers of accounts who asks for a login. Its address is the name of the app there. */
const clientMetadata = (site: string): Plugin => ({
  name: 'client-metadata',
  generateBundle() {
    const metadata = {
      client_id: `${site}/client-metadata.json`,
      client_name: 'dotsixteen',
      client_uri: site,
      redirect_uris: [`${site}/`],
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

const root = 'apps/dotsixteen'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root)
  const site = env.VITE_SITE || SITE
  const commit = env.VITE_BUILD_COMMIT || ''
  const version = env.VITE_APP_VERSION || pkg.version
  const url = URL.parse(site)
  if (url?.protocol !== 'https:' || url.port || url.origin !== site) {
    throw new Error('VITE_SITE must be an HTTPS origin without a port or trailing slash, such as https://main.dotsixteen.de')
  }
  if (commit && !/^[a-f0-9]{40}$/.test(commit)) throw new Error('VITE_BUILD_COMMIT must be a full Git commit SHA')
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('VITE_APP_VERSION must be a semantic version such as 0.48.0')
  return {
    root,
    plugins: [clientMetadata(site), {
      name: 'build-info',
      transformIndexHtml() {
        if (site === 'https://main.dotsixteen.de') return [{ tag: 'meta', attrs: { name: 'build-commit', content: commit } }]
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'build-info.json', source: JSON.stringify({ version, commit }) })
      },
    }, dot(), licenses(), process.env.NO_INLINE ? null : inlineEntry(), offlineFiles()],
    build: {
      outDir: '../../dist',
      emptyOutDir: true,
      modulePreload: false,
      rolldownOptions: {
        input: { index: 'apps/dotsixteen/index.html', sw: 'apps/dotsixteen/src/sw.ts' },
        // A service worker has a fixed address, at the top: it only gets to see what is below it.
        output: { entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
      },
    },
  }
})
