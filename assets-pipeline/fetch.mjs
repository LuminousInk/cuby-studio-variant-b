// Fetch + optimise CC0 assets (Poly Haven, ambientCG) for Cuby Live.
// Output goes to ../live/public/assets/{tex,models,hdri}
//   node fetch.mjs tex|models|hdri [id ...]
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { execSync } from 'node:child_process'
import sharp from 'sharp'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, weld, simplify, textureCompress, resample, flatten, meshopt, compactPrimitive, getBounds } from '@gltf-transform/functions'
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import { writeTexturePack } from './texture-packing.mjs'

const OUT = process.env.ASSET_OUTPUT_DIR ?? join(dirname(new URL(import.meta.url).pathname), '../live/public/assets')
const CACHE = join(dirname(new URL(import.meta.url).pathname), '.cache')
const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' }

async function get(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: UA })
      if (!r.ok) throw new Error(`${r.status} ${url}`)
      return Buffer.from(await r.arrayBuffer())
    } catch (e) {
      if (i === 3) throw e
      await new Promise((res) => setTimeout(res, 1500 * (i + 1)))
    }
  }
}
async function cached(url, name) {
  const p = join(CACHE, name)
  if (existsSync(p)) return readFile(p)
  const b = await get(url)
  await mkdir(dirname(p), { recursive: true })
  await writeFile(p, b)
  return b
}

// ---------- textures ----------
// key: [source, id, size, opts]
export const TEXTURES = {
  cedar: ['ph', 'japanese_cedar_planks', 2048],
  cedar_siding: ['ph', 'japanese_cedar_planks', 1024, { color: { saturation: 0.69 }, cedarGaps: true }],
  board_siding: ['ph', 'weathered_plank_siding', 1024, { color: { brightness: 1.72, saturation: 0.88 } }],
  stucco_exterior: ['ph', 'white_stucco_02', 1024],
  stone_veneer: ['ph', 'stacked_stone_wall', 1024, { color: { brightness: 1.82, saturation: 0.45 } }],
  board_concrete: ['ph', 'wood_textured_concrete', 1024, { color: { brightness: 1.50, saturation: 0.30 } }],
  oak_floor: ['ph', 'oak_wood_planks', 2048],
  light_oak_floor: ['ph', 'laminate_floor_02', 2048],
  walnut_veneer: ['ph', 'natural_walnut_veneer', 1024],
  white_oak_veneer: ['ph', 'white_oak_veneer', 1024],
  ash_veneer: ['ph', 'ash_veneer', 1024],
  deck: ['ph', 'wood_floor_deck', 1024],
  pebbles: ['ph', 'clean_pebbles', 1024],
  river_pebbles: ['ph', 'dry_river_pebbles', 1024],
  forest_ground: ['ph', 'forrest_ground_01', 1024],
  mud_leaves: ['ph', 'brown_mud_leaves_01', 1024],
  stone_path: ['ph', 'grey_stone_path', 1024],
  concrete: ['acg', 'Concrete034', 1024],
  plaster: ['acg', 'Plaster001', 1024],
  travertine: ['acg', 'Travertine009', 1024],
  travertine_warm: ['acg', 'Travertine001', 1024],
  marble: ['acg', 'Marble012', 1024],
  glazed_tile: ['acg', 'Tiles010', 512],
  fabric_weave: ['acg', 'Fabric062', 1024],
  linen: ['ph', 'rough_linen', 1024],
  jute: ['acg', 'Carpet016', 1024],
  grass: ['acg', 'Grass004', 2048],
  coastal_turf: ['acg', 'Grass004', 1024, { arm: false }],
  coastal_dry: ['ph', 'grass_ground', 1024, { colorOnly: true }],
  coastal_rock: ['ph', 'rock_06', 1024, { colorOnly: true }],
  leather: ['acg', 'Leather037', 1024],
  desert_ground: ['ph', 'dry_ground_rocks', 2048],
  sandy_gravel: ['ph', 'sandy_gravel', 1024],
  gravel_light: ['ph', 'gravel_floor_02', 1024],
  bark: ['ph', 'pine_bark', 1024],
}

async function phTextureMaps(id) {
  const files = JSON.parse((await cached(`https://api.polyhaven.com/files/${id}`, `ph/${id}.json`)).toString())
  const pick = (k) => files[k]?.['2k']?.jpg?.url || files[k]?.['2k']?.png?.url
  return {
    color: pick('Diffuse'),
    normal: pick('nor_gl'),
    arm: pick('arm'),
    rough: pick('Rough'),
    ao: pick('AO'),
  }
}

async function acgTextureMaps(id) {
  const zipName = `${id}_2K-JPG.zip`
  const zip = await cached(`https://ambientcg.com/get?file=${zipName}`, `acg/${zipName}`)
  const dir = join(CACHE, 'acg', id)
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'a.zip'), zip)
    execSync(`cd ${dir} && unzip -o -q a.zip`)
  }
  const ls = execSync(`ls ${dir}`).toString().split('\n')
  const f = (suffix) => { const n = ls.find((x) => x.includes(suffix) && x.endsWith('.jpg')); return n ? join(dir, n) : null }
  return { color: f('_Color'), normal: f('_NormalGL'), rough: f('_Roughness'), ao: f('_AmbientOcclusion'), metal: f('_Metalness') }
}

async function load(src) {
  if (!src) return null
  if (src.startsWith('http')) return get(src)
  return readFile(src)
}

async function buildArm({ arm, rough, ao, metal }, size) {
  if (arm) return sharp(await load(arm)).resize(size, size).webp({ quality: 88 }).toBuffer()
  const r = rough ? await sharp(await load(rough)).resize(size, size).greyscale().raw().toBuffer() : null
  const a = ao ? await sharp(await load(ao)).resize(size, size).greyscale().raw().toBuffer() : null
  const m = metal ? await sharp(await load(metal)).resize(size, size).greyscale().raw().toBuffer() : null
  const out = Buffer.alloc(size * size * 3)
  for (let i = 0; i < size * size; i++) {
    out[i * 3] = a ? a[i] : 255
    out[i * 3 + 1] = r ? r[i] : 200
    out[i * 3 + 2] = m ? m[i] : 0
  }
  return sharp(out, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 88 }).toBuffer()
}

async function doTexture(key) {
  const [src, id, size, opts = {}] = TEXTURES[key]
  const maps = src === 'ph' ? await phTextureMaps(id) : await acgTextureMaps(id)
  const dir = join(OUT, 'tex')
  await mkdir(dir, { recursive: true })
  const color = sharp(await load(maps.color)).resize(size, size)
  if (opts.color) color.modulate(opts.color)
  const packed = { color: await color.webp({ quality: 86 }).toBuffer() }
  if (!opts.colorOnly) {
    if (maps.normal) {
      const normal = sharp(await load(maps.normal)).resize(size, size)
      const mapped = opts.cedarGaps ? await cedarGapNormal(normal, size) : normal
      packed.normal = await mapped.webp({ quality: 92 }).toBuffer()
    }
    if (opts.arm !== false) packed.arm = await buildArm(maps, size)
  }
  await writeTexturePack(join(dir, `${key}.bin`), packed)
  console.log('tex', key, id)
}

// Reinforce the scanned board joints with a 1 mm recessed edge at their actual positions.
async function cedarGapNormal(normal, size) {
  const pixels = await normal.toColourspace('srgb').removeAlpha().raw().toBuffer()
  const joints = [0, 48, 94, 141, 185, 232, 280, 326, 373, 419, 468, 514, 560, 604, 650]
  for (let x = 0; x < size; x++) {
    const p = 650 * (x + 0.5) / size
    const gap = joints.reduce((near, joint) => Math.abs(p - joint) < Math.abs(near) ? p - joint : near, Infinity)
    const slope = 1.02 * gap * Math.exp(-0.48 * gap * gap)
    for (let y = 0; y < size; y++) {
      const i = 3 * (y * size + x)
      const nx = pixels[i] / 127.5 - 1 - slope
      const ny = pixels[i + 1] / 127.5 - 1
      const nz = Math.max(0.1, pixels[i + 2] / 127.5 - 1)
      const length = Math.hypot(nx, ny, nz)
      pixels[i] = Math.round(127.5 * (nx / length + 1))
      pixels[i + 1] = Math.round(127.5 * (ny / length + 1))
      pixels[i + 2] = Math.round(127.5 * (nz / length + 1))
    }
  }
  return sharp(pixels, { raw: { width: size, height: size, channels: 3 } })
}

// ---------- models ----------
// key: [polyhaven id, texture size, simplify ratio (0..1, 1 = keep), max triangles hint]
export const MODELS = {
  rock_moss_1: ['rock_moss_set_01', 1024, 0.5],
  rock_moss_2: ['rock_moss_set_02', 1024, 0.5],
  boulder: ['boulder_01', 1024, 0.4],
  boulder_b: ['namaqualand_boulder_02', 1024, 0.4],
  boulder_c: ['namaqualand_boulder_05', 1024, 0.4],
  stone: ['stone_01', 512, 0.5],
  grass_clump_a: ['grass_medium_01', 512, 0.6],
  grass_clump_b: ['grass_medium_02', 512, 0.6],
  fern: ['fern_02', 512, 0.6],
  shrub_a: ['shrub_01', 512, 0.5],
  shrub_b: ['shrub_02', 512, 0.5],
  shrub_c: ['shrub_04', 512, 0.5],
  moss: ['moss_01', 512, 0.6],
  coastal_boulder: ['namaqualand_boulder_03', 512, 0.025, 0.02],
  coastal_outcrop: ['rock_face_02', 512, 0.018, 0.018],
  sofa_a: ['sofa_02', 1024, 0.7],
  sofa_b: ['sofa_03', 1024, 0.7],
  armchair_a: ['ArmChair_01', 1024, 0.7],
  armchair_b: ['modern_arm_chair_01', 1024, 0.7],
  lounge_chair: ['mid_century_lounge_chair', 1024, 0.7],
  coffee_table_round: ['coffee_table_round_01', 1024, 0.8],
  coffee_table_modern: ['modern_coffee_table_01', 1024, 0.8],
  side_table: ['side_table_01', 512, 0.8],
  dining_chair: ['dining_chair_02', 1024, 0.7],
  dining_table_round: ['round_wooden_table_01', 1024, 0.8],
  ottoman: ['Ottoman_01', 512, 0.8],
  throw_pillows: ['throw_pillows_01', 512, 0.8],
  bar_stool: ['bar_chair_round_01', 512, 0.8],
  cabinet: ['modern_wooden_cabinet', 1024, 0.8],
  drawer_cabinet: ['drawer_cabinet', 1024, 0.8],
  ceiling_lamp: ['modern_ceiling_lamp_01', 512, 0.8],
  ceiling_fan: ['ceiling_fan', 512, 0.8],
  potted_plant_a: ['potted_plant_01', 1024, 0.6],
  potted_plant_b: ['potted_plant_02', 1024, 0.6],
  vase_a: ['ceramic_vase_01', 512, 0.8],
  vase_b: ['ceramic_vase_03', 512, 0.8],
  frame_a: ['hanging_picture_frame_01', 512, 0.9],
  frame_b: ['hanging_picture_frame_02', 512, 0.9],
  books: ['decorative_book_set_01', 512, 0.8],
  bowl: ['wooden_bowl_01', 512, 0.8],
  aircon: ['exterior_aircon_unit', 512, 0.8],
  outdoor_set: ['outdoor_table_chair_set_01', 1024, 0.7],
  quiver_tree: ['quiver_tree_01', 1024, 0.35],
  rooibos: ['wild_rooibos_bush', 512, 0.4],
  searsia: ['searsia_lucida', 512, 0.35],
  othonna: ['othonna_cerarioides', 512, 0.5],
  succulent: ['cheiridopsis_succulent', 512, 0.5],
  didelta: ['didelta_spinosa', 512, 0.5],
  iceplant: ['crystalline_iceplant', 512, 0.5],
  potted_plant_c: ['potted_plant_04', 512, 0.6],
  // --- modern California home furniture (see CREDITS.md) ---
  f_sofa: ['sofa_02', 1024, 0.9],
  f_armchair: ['modern_arm_chair_01', 1024, 0.9],
  f_coffeeTable: ['modern_coffee_table_01', 1024, 0.9],
  f_diningChair: ['dining_chair_02', 1024, 0.88],
  f_diningTable: ['round_wooden_table_01', 1024, 0.9],
  f_barStool: ['metal_stool_01', 512, 0.8],
  f_nightstand: ['side_table_01', 512, 0.9],
  f_dresser: ['drawer_cabinet', 1024, 0.65],
  f_plantPot: ['potted_plant_02', 512, 0.18, 0.02],
  f_plantPot_2: ['potted_plant_04', 512, 0.9],
  f_vase: ['ceramic_vase_01', 512, 0.9],
  f_vase_2: ['ceramic_vase_03', 512, 0.9],
  f_tableLamp: ['industrial_pipe_lamp', 512, 0.8],
  f_books: ['book_encyclopedia_set_01', 512, 0.03, 0.2],
  f_outdoorChair: ['outdoor_table_chair_set_01', 1024, 0.9, 0.002, /chair_01/],
  // Small staging props use compact, single-detail meshes on every quality tier.
  f_stagingBook: ['book_encyclopedia_set_01', 256, 0.16, 0.04, /book14$/],
  f_stagingPillow: ['throw_pillows_01', 256, 0.12, 0.025, /pillow02$/],
  f_stagingVase: ['ceramic_vase_04', 384, 0.12, 0.015],
  f_stagingBowl: ['wooden_bowl_01', 384, 0.16, 0.012],
  f_stagingBasket: ['wicker_basket_01', 384, 0.15, 0.025],
  f_stagingBoard: ['wooden_cutting_board', 384, 0.16, 0.02],
  f_stagingKettle: ['vintage_electric_kettle', 384, 0.12, 0.02],
  f_stagingLemon: ['lemon', 256, 0.08, 0.03],
  f_stagingPlant: ['potted_plant_04', 256, 0.28, 0.025],
}

async function doModel(key) {
  const [id, texSize, ratio, err = 0.002, keep] = MODELS[key]
  const files = JSON.parse((await cached(`https://api.polyhaven.com/files/${id}`, `ph/${id}.json`)).toString())
  const g = files.gltf?.['1k']?.gltf || files.gltf?.['2k']?.gltf
  if (!g) throw new Error('no gltf for ' + id)
  const dir = join(CACHE, 'models', id)
  await mkdir(dir, { recursive: true })
  const gltfPath = join(dir, `${id}.gltf`)
  if (!existsSync(gltfPath)) {
    await writeFile(gltfPath, await get(g.url))
    for (const [rel, info] of Object.entries(g.include || {})) {
      const p = join(dir, rel)
      await mkdir(dirname(p), { recursive: true })
      await writeFile(p, await get(info.url))
    }
  }
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const doc = await io.read(gltfPath)
  if (keep) {
    for (const node of doc.getRoot().listNodes()) {
      if (!keep.test(node.getName())) node.dispose()
    }
    const kept = doc.getRoot().listNodes()[0]
    if (kept) {
      const b = getBounds(kept)
      kept.setTranslation([
        -(b.min[0] + b.max[0]) / 2,
        -b.min[1],
        -(b.min[2] + b.max[2]) / 2,
      ])
    }
  }
  const before = countTris(doc)
  await MeshoptSimplifier.ready
  const steps = [dedup(), flatten(), weld({})]
  if (ratio < 1) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: err, lockBorder: false }))
  steps.push(
    resample(),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texSize, texSize], quality: 86 }),
  )
  await doc.transform(...steps)
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) compactPrimitive(prim)
  await MeshoptEncoder.ready
  io.registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  const after = countTris(doc)
  await mkdir(join(OUT, 'models'), { recursive: true })
  const out = join(OUT, 'models', `${key}.glb`)
  await io.write(out, doc)
  const kb = Math.round((await readFile(out)).length / 1024)
  console.log('model', key, id, `tris ${before} -> ${after}`, `${kb} KB`)
}

function countTris(doc) {
  let n = 0
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const idx = p.getIndices(); const pos = p.getAttribute('POSITION')
    n += idx ? idx.getCount() / 3 : (pos ? pos.getCount() / 3 : 0)
  }
  return n
}

// ---------- HDRIs ----------
export const HDRIS = {
  golden: 'kloppenheim_06_puresky',
  evening: 'evening_road_01_puresky',
  day: 'qwantani_afternoon_puresky',
  dusk: 'qwantani_dusk_2_puresky',
}
async function doHdri(key) {
  const id = HDRIS[key]
  const files = JSON.parse((await cached(`https://api.polyhaven.com/files/${id}`, `ph/${id}.json`)).toString())
  const url = files.hdri['2k'].hdr.url
  await mkdir(join(OUT, 'hdri'), { recursive: true })
  await writeFile(join(OUT, 'hdri', `${key}.hdr`), await get(url))
  console.log('hdri', key, id)
}

const [kind, ...ids] = process.argv.slice(2)
const table = kind === 'tex' ? TEXTURES : kind === 'models' ? MODELS : HDRIS
const fn = kind === 'tex' ? doTexture : kind === 'models' ? doModel : doHdri
const list = ids.length ? ids : Object.keys(table)
let i = 0
const conc = kind === 'models' ? 2 : 4
await Promise.all(Array.from({ length: conc }, async () => {
  while (i < list.length) {
    const k = list[i++]
    try { await fn(k) } catch (e) { console.log('FAIL', kind, k, e.message) }
  }
}))
