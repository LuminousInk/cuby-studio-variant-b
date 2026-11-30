import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  base: './',
  // EZ-Tree's distributed bundle embeds and eagerly loads all its textures as data URLs.
  resolve: { alias: { '@dgreenheck/ez-tree': fileURLToPath(new URL('./node_modules/@dgreenheck/ez-tree/src/lib/index.js', import.meta.url)) } },
  optimizeDeps: { exclude: ['@dgreenheck/ez-tree'] },
  plugins: [react(), {
    // CUBY_PUBLIC=1 builds the public website version: the client's LA Rebuild plan and its solved furniture
    // layouts are replaced by empty modules, so they never ship in public JS (the home auto-registers by glob).
    name: 'cuby-public-build',
    enforce: 'pre',
    load(id) {
      if (process.env.CUBY_PUBLIC !== '1') return
      if (/[\\/]model[\\/]homes[\\/]laRebuild\.ts$/.test(id)) return 'export {}'
      if (/[\\/]model[\\/]homes[\\/]laRebuildLayouts\.json$/.test(id)) return '{}'
    },
  }, {
    name: 'ez-tree-local-textures',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './textures' && importer?.endsWith('/@dgreenheck/ez-tree/src/lib/tree.js')) {
        return fileURLToPath(new URL('./src/landscape/treeTextures.ts', import.meta.url))
      }
    },
  }],
  server: { host: true, port: 5180 },
  preview: { host: true, port: 4180 },
  build: { target: 'es2022', cssCodeSplit: false, assetsInlineLimit: (file: string) => (file.endsWith('.woff2') ? true : undefined), chunkSizeWarningLimit: 4000 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Geometry-heavy suites compete for CPU and heap on the shared integration runner.
    maxWorkers: 2,
    testTimeout: 120000,
    hookTimeout: 120000,
    server: { deps: { inline: [/@dgreenheck\/ez-tree/] } },
  },
})
