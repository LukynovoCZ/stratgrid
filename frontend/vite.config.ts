import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  envDir: fileURLToPath(new URL('..', import.meta.url)),
  base: './',
  plugins: [react(), tailwindcss(), {
    name: 'stratgrid-offline-index',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle).filter(name =>
        name.startsWith('assets/') && (/\.(js|css)$/.test(name) || /latin.*\.woff2$/.test(name)))
      // Rotate the worker on code or basemap changes, independently of scheduled data updates.
      const worker = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
      const manifest = JSON.stringify(assets.sort())
      const hash = createHash('sha256').update(worker).update(manifest)
      hash.update(readFileSync(new URL('./index.html', import.meta.url)))
      hash.update(readFileSync(new URL('./public/manifest.webmanifest', import.meta.url)))
      for (const folder of ['maps', 'brand']) {
        const base = new URL('./public/' + folder + '/', import.meta.url)
        for (const file of readdirSync(base).sort()) hash.update(readFileSync(new URL(file, base)))
      }
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: manifest })
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker
        .replace('__SHELL_VERSION__', hash.digest('hex').slice(0, 16))
        .replace('__SHELL_ASSETS__', manifest) })
    },
  }],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    license: { fileName: 'licenses/BUNDLED_DEPENDENCIES.md' },
    chunkSizeWarningLimit: 600,
  },
})
