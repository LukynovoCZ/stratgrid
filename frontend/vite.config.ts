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
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(assets) })
    },
  }],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    license: { fileName: 'licenses/BUNDLED_DEPENDENCIES.md' },
    chunkSizeWarningLimit: 600,
  },
})
