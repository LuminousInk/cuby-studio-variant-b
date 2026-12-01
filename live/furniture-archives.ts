import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { RECIPE_PACKAGES } from './src/furniture/recipePackages.ts'

/** Keep staged models individually streamable. Catalog-only options share bounded archives. */
export function furnitureArchives(publicAssets: string): Plugin {
  const modelPath = join(publicAssets, 'assets/models')
  const direct = new Set(Object.values(RECIPE_PACKAGES).flatMap(({ pieces }) => Object.values(pieces)))
  for (const key of ['dc_rug_jute_9x12', 'dc_floor_arc', 'tb_coffee_nesting_pair', 'bb_painted_twin']) direct.add(key)
  const files = readdirSync(modelPath).filter((name) => /^(?:bb|dc|kt|od|se|tb)_.+\.json$/.test(name))
  const index: Record<string, string> = {}
  const archives = new Map<string, string[]>()
  for (const lod of ['', '-lod50']) {
    let size = 0
    let group: string[] = []
    const flush = () => {
      if (!group.length) return
      const archive = `catalog-${archives.size + 1}.json`
      archives.set(archive, group)
      for (const name of group) index[name] = archive
      group = []
      size = 0
    }
    for (const name of files) {
      const stem = name.slice(0, -5)
      if (stem.endsWith('-lod50') !== !!lod || direct.has(lod ? stem.slice(0, -lod.length) : stem)) continue
      const bytes = statSync(join(modelPath, name)).size
      if (size + bytes > 1_500_000) flush()
      group.push(name)
      size += bytes
    }
    flush()
  }
  return {
    name: 'cuby-furniture-archives',
    apply: 'build',
    config: () => ({ define: { 'import.meta.env.CUBY_MODEL_ARCHIVES': JSON.stringify(index) } }),
    writeBundle: {
      order: 'post',
      sequential: true,
      handler(output) {
        if (!output.dir) return
        const destination = join(output.dir, 'assets/models')
        for (const [archive, names] of archives) {
          const records = names.map((name) => `${JSON.stringify(name)}:${readFileSync(join(modelPath, name), 'utf8')}`)
          writeFileSync(join(destination, archive), '{' + records.join(',') + '}')
          for (const name of names) rmSync(join(destination, name))
        }
      },
    },
  }
}
