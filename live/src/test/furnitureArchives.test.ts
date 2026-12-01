import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { MODEL_ARCHIVE_CAP, planFurnitureArchives } from '../../furniture-archives'
import { ASSET_MODELS } from '../furniture/assetCatalog'
import { RECIPE_PACKAGES } from '../furniture/recipePackages'

const modelPath = fileURLToPath(new URL('../../public/assets/models', import.meta.url))
const { index, archives } = planFurnitureArchives(modelPath)
const files = readdirSync(modelPath)

describe('furniture archives', () => {
  it('indexes every staged scan and keeps its LODs in separate archives', () => {
    const members = new Map<string, Set<string>>()
    for (const { id, pieces } of Object.values(RECIPE_PACKAGES)) {
      for (const key of Object.values(pieces)) {
        const owners = members.get(key) ?? new Set()
        owners.add(id)
        members.set(key, owners)
      }
    }
    for (const key of ['dc_rug_jute_9x12', 'dc_floor_arc', 'tb_coffee_nesting_pair', 'bb_painted_twin']) {
      members.set(key, new Set(['shared']))
      expect(index[`${key}.json`]?.[0], key).toMatch(/^staged-shared-/)
    }
    const compact = new Set(Object.values(ASSET_MODELS).flat().filter(({ lod50 }) => lod50).map(({ key }) => key))
    for (const [key, owners] of members) {
      const full = index[`${key}.json`]
      expect(full?.[0], key).toMatch(/^staged-/)
      if (owners.size > 1) expect(full[0], key).toMatch(/^staged-shared-/)
      if (compact.has(key)) {
        const low = index[`${key}-lod50.json`]
        expect(low?.[0], key).toMatch(/-lod50-\d+\.json$/)
        expect(low[0], key).not.toBe(full[0])
      }
      for (const name of files.filter((name) => name.startsWith(`${key}-lod`) || name === `${key}-full.json`)) {
        expect(index[name]?.[0], name).toMatch(/^staged-/)
      }
    }
  })

  it('keeps every archive within its cap and indexes exact, non-overlapping byte ranges', () => {
    const covered = new Set<string>()
    for (const [archive, { names, bytes }] of archives) {
      let cursor = 1 // Opening brace.
      for (const name of names) {
        expect(covered.has(name), name).toBe(false)
        if (cursor > 1) cursor++ // Separator before each record after the first.
        cursor += Buffer.byteLength(JSON.stringify(name) + ':')
        const length = statSync(join(modelPath, name)).size
        expect(index[name], name).toEqual([archive, cursor, length])
        cursor += length
        covered.add(name)
      }
      expect(bytes, archive).toBe(cursor + 1)
      expect(bytes, archive).toBeLessThanOrEqual(MODEL_ARCHIVE_CAP)
    }
    expect(covered.size).toBe(Object.keys(index).length)
  })
})
