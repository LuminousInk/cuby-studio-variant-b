import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

export default defineConfig({
  base: './',
  define: { 'import.meta.env.CUBY_PUBLIC': JSON.stringify(process.env.CUBY_PUBLIC === '1' ? '1' : '0') },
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
      if (/[\\/]model[\\/]homes[\\/]laRebuildStyles\.ts$/.test(id)) return `
        export const LA_REBUILD_STYLES = []
        export const hasLaInteriors = () => false
        export const laInteriorStyle = (id) => ({ id, palette: {}, materials: [] })
        export const laStyledFurniture = () => []
        export const laStyleWallPaint = (_home, _id, _faces, paint) => paint
        export const laStyleWallDefault = () => ''
        export const laSpecWithInterior = (home) => home
      `
      if (/[\\/]ui[\\/]presentationCatalog\.json$/.test(id)) {
        const { 'la-rebuild': _private, ...publicCatalog } = JSON.parse(readFileSync(id, 'utf8'))
        return JSON.stringify(publicCatalog)
      }
    },
    writeBundle({ dir }) {
      if (process.env.CUBY_PUBLIC !== '1' || !dir) return
      const assets = join(dir, 'assets')
      for (const name of ['lightmaps/la-rebuild', 'landing/la-rebuild.webp', 'thumbs/la-rebuild.webp',
        'previews/la-rebuild.json', 'la-styles.webp']) rmSync(join(assets, name), { recursive: true, force: true })
      const presentation = join(assets, 'presentation')
      for (const name of existsSync(presentation) ? readdirSync(presentation) : []) {
        if (name.startsWith('la-rebuild-')) rmSync(join(presentation, name), { force: true })
      }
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
