import { readdirSync, statSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { RECIPE_PACKAGES } from './src/furniture/recipePackages.ts'

export const MODEL_ARCHIVE_CAP = 6_000_000
const STAGED_TARGET = 3_000_000
const CATALOG_TARGET = 1_500_000
const SMALL_ROOM = 1_000_000
type ArchiveRecord = [archive: string, offset: number, bytes: number]

const roomForSlot = (slot: string) => /^(outdoor|garden)/i.test(slot) ? 'terrace'
  : /^(bed|nightstand|dresser|wardrobe)/i.test(slot) ? 'bedroom'
    : /^(dining|barStool|barCart|kitchen|island)/i.test(slot) ? 'kitchen' : 'living'

export function planFurnitureArchives(modelPath: string, include: (name: string) => boolean = () => true) {
  const staged = new Map<string, { packages: Set<string>; room: string }>()
  const addPiece = (key: string, pack: string, room: string) => {
    let piece = staged.get(key)
    if (!piece) staged.set(key, piece = { packages: new Set(), room })
    piece.packages.add(pack)
  }
  for (const { id, pieces } of Object.values(RECIPE_PACKAGES)) {
    for (const [slot, key] of Object.entries(pieces)) addPiece(key, id, roomForSlot(slot))
  }
  // Stage overrides and pieces shared by several layouts outside the recipe defaults.
  for (const key of ['dc_rug_jute_9x12', 'dc_floor_arc', 'tb_coffee_nesting_pair']) addPiece(key, 'shared', 'living')
  addPiece('bb_painted_twin', 'shared', 'bedroom')
  addPiece('se_sofa_curved_boucle', 'desert-modern', 'living')
  addPiece('se_sofa_compact', 'modern-farmhouse', 'living')

  const files = readdirSync(modelPath).sort().flatMap((name) => {
    if (!include(name)) return []
    const match = /^(.+?)(-(?:full|lod\d+))?\.json$/.exec(name)
    if (!match) return []
    const [, key, suffix] = match
    const piece = staged.get(key)
    if (!piece && !/^(?:bb|dc|kt|od|se|tb)_/.test(key)) return []
    const owner = piece && (piece.packages.size > 1 ? 'shared' : [...piece.packages][0])
    return [{ name, lod: suffix ?? '-full', room: piece && `staged-${owner}-${piece.room}`,
      owner, bytes: statSync(join(modelPath, name)).size, prefix: JSON.stringify(name) + ':' }]
  })

  const roomSizes = new Map<string, number>()
  for (const file of files) {
    if (!file.room) continue
    const group = file.room + file.lod
    roomSizes.set(group, (roomSizes.get(group) ?? 2) + Buffer.byteLength(file.prefix) + file.bytes + 1)
  }
  const largeRooms = new Set(files.filter((file) => file.room &&
    (roomSizes.get(file.room + file.lod) ?? 0) >= SMALL_ROOM).map((file) => file.room))

  const groups = new Map<string, typeof files>()
  for (const file of files) {
    const { room, owner, lod } = file
    const label = !room ? 'catalog' : largeRooms.has(room) ? room : `staged-${owner}-other`
    const group = label + lod
    let records = groups.get(group)
    if (!records) groups.set(group, records = [])
    records.push(file)
  }
  const index: Record<string, ArchiveRecord> = {}
  const archives = new Map<string, { names: string[]; bytes: number }>()
  for (const [group, records] of groups) {
    const target = group.startsWith('catalog-') ? CATALOG_TARGET : STAGED_TARGET
    let part = 0
    let archive = ''
    let names: string[] = []
    let bytes = 2 // Braces.
    for (const record of records) {
      const prefixBytes = Buffer.byteLength(record.prefix)
      const recordBytes = prefixBytes + record.bytes
      if (recordBytes + 2 > MODEL_ARCHIVE_CAP) {
        throw new Error(`Model ${record.name} exceeds the ${MODEL_ARCHIVE_CAP}-byte archive cap`)
      }
      if (!names.length || bytes + 1 + recordBytes > target) {
        archive = `${group}-${++part}.json`
        names = []
        bytes = 2
      }
      const offset = bytes - 1 + (names.length ? 1 : 0) + prefixBytes
      index[record.name] = [archive, offset, record.bytes]
      bytes = offset + record.bytes + 1
      names.push(record.name)
      archives.set(archive, { names, bytes })
    }
  }
  return { index, archives }
}

export function furnitureArchives(publicAssets: string, include?: (name: string) => boolean): Plugin {
  const modelPath = join(publicAssets, 'assets/models')
  let archives: ReturnType<typeof planFurnitureArchives>['archives']
  return {
    name: 'cuby-furniture-archives',
    apply: 'build',
    config() {
      const plan = planFurnitureArchives(modelPath, include)
      archives = plan.archives
      return { define: { 'import.meta.env.CUBY_MODEL_ARCHIVES': JSON.stringify(plan.index) } }
    },
    writeBundle: {
      order: 'post',
      sequential: true,
      async handler(output) {
        if (!output.dir) return
        const destination = join(output.dir, 'assets/models')
        for (const [archive, { names, bytes }] of archives) {
          const chunks: Buffer[] = [Buffer.from('{')]
          for (const name of names) {
            if (chunks.length > 1) chunks.push(Buffer.from(','))
            chunks.push(Buffer.from(JSON.stringify(name) + ':'), await readFile(join(modelPath, name)))
          }
          chunks.push(Buffer.from('}'))
          const contents = Buffer.concat(chunks)
          if (contents.length !== bytes) throw new Error(`Model files changed while building ${archive}`)
          await writeFile(join(destination, archive), contents)
          await Promise.all(names.map((name) => rm(join(destination, name))))
        }
      },
    },
  }
}
