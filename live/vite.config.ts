import { furnitureArchives } from './furniture-archives.ts'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { LA_REBUILD_PLAN_REVISION } from './src/model/homes/planRevisions.ts'

const publicBuild = process.env.CUBY_PUBLIC === '1'
const privateParcel = fileURLToPath(new URL('./private-assets/parcel/site.bin', import.meta.url))
const publicAssets = fileURLToPath(new URL('./public', import.meta.url))
const isPublicAsset = (path: string) => !/(?:^|[\/\\])(?:la-rebuild(?:[-./\\]|$)|la-(?:styles|window)\.)/i.test(path)

// Resolve against the packaged files so a partial copy never advertises a missing station.
function panoramaManifest() {
  const root = join(publicAssets, 'assets/panos')
  type Entry = { complete: boolean; stations: Array<{ id: string; view: { planRevision?: number } }> }
  const read = (path: string): Record<string, Entry> =>
    existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
  const publicEntries = read(join(root, 'manifest.json'))
  delete publicEntries['la-rebuild']
  const privateEntry = publicBuild ? undefined : read(join(root, 'la-rebuild/manifest.json'))['la-rebuild']
  const entries = privateEntry ? { ...publicEntries, 'la-rebuild': privateEntry } : publicEntries
  const safeId = /^[a-z0-9][a-z0-9-]*$/
  return Object.fromEntries(Object.entries(entries).filter(([home]) => safeId.test(home)).map(([home, entry]) => {
    const planRevision = home === 'la-rebuild' ? LA_REBUILD_PLAN_REVISION : undefined
    const stations = entry.stations.filter(({ id, view }) => view.planRevision === planRevision &&
      safeId.test(id) && existsSync(join(root, home, `${id}.webp`)))
    return [home, { complete: entry.complete && stations.length === entry.stations.length, stations }]
  }))
}

const bakedPanoramas = panoramaManifest()

export default defineConfig({
  base: './',
  define: {
    'import.meta.env.CUBY_PUBLIC': JSON.stringify(publicBuild ? '1' : '0'),
    __CUBY_PANORAMAS__: JSON.stringify(bakedPanoramas),
    __CUBY_PHOTO_TOURS__: JSON.stringify(Object.keys(bakedPanoramas).filter((id) => bakedPanoramas[id].stations.length)),
  },
  // EZ-Tree's distributed bundle embeds and eagerly loads all its textures as data URLs.
  resolve: { alias: { '@dgreenheck/ez-tree': fileURLToPath(new URL('./node_modules/@dgreenheck/ez-tree/src/lib/index.js', import.meta.url)) } },
  optimizeDeps: { exclude: ['@dgreenheck/ez-tree'] },
  plugins: [react(), furnitureArchives(publicAssets, publicBuild ? isPublicAsset : undefined), {
    name: 'model-titles',
    resolveId(id) {
      if (id === 'virtual:cuby-model-titles') return '\0' + id
    },
    load(id) {
      if (id !== '\0virtual:cuby-model-titles') return
      const source = fileURLToPath(new URL('./src/furniture/modelCredits.json', import.meta.url))
      this.addWatchFile(source)
      const credits = JSON.parse(readFileSync(source, 'utf8')) as Record<string, { title: string }>
      return `export default ${JSON.stringify(Object.fromEntries(
        Object.entries(credits).map(([key, { title }]) => [key, title]),
      ))}`
    },
  }, {
    name: 'third-party-notices',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'assets/THIRD_PARTY_NOTICES.md',
        source: readFileSync(new URL('../THIRD_PARTY_NOTICES.md', import.meta.url)) })
    },
  }, {
    // Public builds exclude the client's model, styling inventories and presentation files.
    name: 'cuby-public-build',
    enforce: 'pre',
    config(_config, { command }) {
      if (publicBuild && command === 'build') return { publicDir: false }
    },
    load(id) {
      if (/[\\/]ui[\\/]presentationCatalog\.json$/.test(id)) {
        const catalog = JSON.parse(readFileSync(id, 'utf8')) as Record<string, { stops: string[] }>
        if (publicBuild) delete catalog['la-rebuild']
        for (const [home, entry] of Object.entries(catalog)) {
          entry.stops = entry.stops.filter((id) => existsSync(join(publicAssets, 'assets/presentation', `${home}-pano-${id}.webp`)))
        }
        return JSON.stringify(catalog)
      }
      if (!publicBuild) return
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
      if (!output.dir) return
      if (publicBuild) cpSync(publicAssets, output.dir, {
        recursive: true,
        filter: (path) => isPublicAsset(relative(publicAssets, path)),
      })
      const legacy = join(output.dir, 'assets/presentation')
      if (!existsSync(legacy)) return
      for (const file of readdirSync(legacy)) {
        const match = /^(.+)-pano-(.+)\.webp$/.exec(file)
        if (!match) continue
        const [, home, id] = match
        const baked = bakedPanoramas[home]
        if (baked?.complete || baked?.stations.some((station) => station.id === id)) {
          rmSync(join(legacy, file))
        }
      }
    },
  }, {
    name: 'private-parcel',
    apply: 'build',
    config() {
      return { define: { __CUBY_PRIVATE_PARCEL__: JSON.stringify(!publicBuild && existsSync(privateParcel)) } }
    },
    generateBundle() {
      if (!publicBuild && existsSync(privateParcel)) this.emitFile({
        type: 'asset', fileName: 'assets/terrain/la-rebuild-parcel.bin', source: readFileSync(privateParcel),
      })
    },
  }, {
    name: 'private-parcel-serve',
    apply: 'serve',
    config() { return { define: { __CUBY_PRIVATE_PARCEL__: 'false' } } },
  }, {
    name: 'ez-tree-local-textures',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './textures' && importer?.endsWith('/@dgreenheck/ez-tree/src/lib/tree.js')) {
        return fileURLToPath(new URL('./src/landscape/treeTextures.ts', import.meta.url))
      }
    },
  }, {
    name: 'cuby-blob-workers',
    apply: 'build',
    enforce: 'post',
    transform(code, id) {
      if (!/\/(?:assetDecode|floorSolver)\.worker\.ts\?worker&inline$/.test(id)) return
      // Let the app's decoder handle failure when the host won't start a blob worker.
      const fallback = /return new Worker\(\s*["']data:text\/javascript;charset=utf-8,["']\s*\+\s*encodeURIComponent\(jsContent\),\s*\{[^}]*\}\s*\);?/
      if (!fallback.test(code)) throw new Error('The inline worker wrapper changed')
      return code.replace(fallback, 'if (objURL) URL.revokeObjectURL(objURL); throw e;')
    },
  }],
  server: {
    host: true, port: 5180,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**', '**/private-assets/**'] },
  },
  preview: { host: true, port: 4180 },
  build: { target: 'es2022', cssCodeSplit: false, chunkSizeWarningLimit: 4000 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Public transforms replace the private home modules with stubs. Vitest's
    // default disk cache key does not account for CUBY_PUBLIC.
    fsModuleCachePath: fileURLToPath(new URL(`./node_modules/.vitest-cache/${publicBuild ? 'public' : 'private'}`, import.meta.url)),
    // Geometry-heavy suites compete for CPU and heap on the shared integration runner.
    maxWorkers: 2,
    testTimeout: 120000,
    hookTimeout: 120000,
    server: { deps: { inline: [/@dgreenheck\/ez-tree/] } },
  },
})
