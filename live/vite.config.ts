import { furnitureArchives } from './furniture-archives.ts'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { cpSync, readFileSync } from 'node:fs'
import { relative } from 'node:path'

const publicBuild = process.env.CUBY_PUBLIC === '1'
const publicAssets = fileURLToPath(new URL('./public', import.meta.url))

export default defineConfig({
  base: './',
  define: { 'import.meta.env.CUBY_PUBLIC': JSON.stringify(publicBuild ? '1' : '0') },
  // EZ-Tree's distributed bundle embeds and eagerly loads all its textures as data URLs.
  resolve: { alias: { '@dgreenheck/ez-tree': fileURLToPath(new URL('./node_modules/@dgreenheck/ez-tree/src/lib/index.js', import.meta.url)) } },
  optimizeDeps: { exclude: ['@dgreenheck/ez-tree'] },
  plugins: [react(), furnitureArchives(publicAssets), {
    // Public builds exclude the client's model, styling inventories and presentation files.
    name: 'cuby-public-build',
    enforce: 'pre',
    config(_config, { command }) {
      if (publicBuild && command === 'build') return { publicDir: false }
    },
    load(id) {
      if (!publicBuild) return
      if (/[\\/]ui[\\/]presentationCatalog\.json$/.test(id)) {
        const catalog = JSON.parse(readFileSync(id, 'utf8')) as Record<string, unknown>
        delete catalog['la-rebuild']
        return JSON.stringify(catalog)
      }
      if (/[\\/]model[\\/]homes[\\/]laRebuild\.ts$/.test(id)) return 'export {}'
      if (/[\\/]model[\\/]homes[\\/]laRebuildLayouts\.json$/.test(id)) return '{}'
      if (/[\\/]model[\\/]homes[\\/]laRebuildStyles\.ts$/.test(id)) return `
        export const LA_REBUILD_STYLES = []
        export const LA_DEFAULT_STYLE = ''
        export const hasLaInteriors = () => false
        export const laInteriorStyle = (id) => ({ id, palette: {}, materials: [] })
        export const laStyledFurniture = () => []
        export const laStyleWallPaint = (_home, _id, _faces, paint) => paint
        export const laStyleWallDefault = () => ''
        export const laSpecWithInterior = (home) => home
      `
    },
    writeBundle(output) {
      if (publicBuild && output.dir) cpSync(publicAssets, output.dir, {
        recursive: true,
        filter: (path) => !/(?:^|[\\/])(?:la-rebuild(?:[-./\\]|$)|la-(?:styles|window)\.)/i.test(relative(publicAssets, path)),
      })
    },
  }, {
    name: 'ez-tree-local-textures',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './textures' && importer?.endsWith('/@dgreenheck/ez-tree/src/lib/tree.js')) {
        return fileURLToPath(new URL('./src/landscape/treeTextures.ts', import.meta.url))
      }
    },
  }, {
    name: 'asset-decode-blob-worker',
    apply: 'build',
    enforce: 'post',
    transform(code, id) {
      if (!id.endsWith('/assetDecode.worker.ts?worker&inline')) return
      // Let the app's decoder handle failure when the host won't start a blob worker.
      const fallback = /return new Worker\(\s*["']data:text\/javascript;charset=utf-8,["']\s*\+\s*encodeURIComponent\(jsContent\),\s*\{[^}]*\}\s*\);?/
      if (!fallback.test(code)) throw new Error('The asset decode worker wrapper changed')
      return code.replace(fallback, 'if (objURL) URL.revokeObjectURL(objURL); throw e;')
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
