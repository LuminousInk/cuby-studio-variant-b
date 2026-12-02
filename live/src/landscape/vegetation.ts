import * as THREE from 'three'
import type { SiteSpec, TreeSpec, V2, ViewSpec } from '../model/spec'
import { loadModelLod, modelLodKey, modelParts, variantNames } from '../engine/models'
import { batchByCluster } from '../engine/batch'
import { createInstanceBatch, instanceGeometry, isInstanceBatch, releaseInstanceIndex } from '../engine/instances'
import { mulberry, pointInPoly } from '../builder/geo'
import { oceanLevel } from './terrain'
import { makeCoast, isStreet, type Coast } from './coastalSite'
import { gullyAt } from './landform'
import { instanceScrub } from './scrub'
import type { GroundFn } from './terrain'
import { pathSides, segmentDistance } from './groundMaterial'
import { plantingClearance, type ClearsPlanting } from './plantingClearance'
import { makeGrassClump } from './grassClump'
import { CONIFER_SPECIES, coniferGeometry, coniferMaterials } from './conifer'
import { addFoliageWind, addLeafCoverage, addLeafTransmission, PROC_SPECIES, procMaterial, procVariants } from './coastal'
import type { CoastalDetail } from './coastal'
import { instanceSpecimenTrees, isSpecimenTree } from './specimenTrees'
import type { Canopy, SurveyedTree, TerrainImagery } from './terrainImagery'

// ---------------------------------------------------------------------------------------------
// Instanced scatter: every model part becomes one InstancedMesh, so a forest is a handful of draws.
// ---------------------------------------------------------------------------------------------

const ROCK_GRADE = { sat: 0.1, gain: 1.85, tint: '#ebe8e2' }

/** bed planting palette: key -> model(s), scale, options */
export const PLANTS: Record<string, { keys: string[]; scale: number; variants?: boolean; shadow?: boolean; radial?: number; sink?: number; proc?: string }> = {
  // coastal Southern California palette (procedural, see coastal.ts)
  agave: { keys: [], proc: 'agave', scale: 1 },
  aloe: { keys: [], proc: 'aloe', scale: 1 },
  birdOfParadise: { keys: [], proc: 'birdOfParadise', scale: 1 },
  lavender: { keys: [], proc: 'lavender', scale: 1, shadow: false },
  rosemary: { keys: [], proc: 'rosemary', scale: 1, shadow: false },
  chaparral: { keys: [], proc: 'chaparral', scale: 0.9 },
  pineSmall: { keys: ['pine_small'], scale: 0.55, variants: true, radial: 0.5, sink: -0.05 },
  fern: { keys: ['fern'], scale: 0.9 },
  moss: { keys: ['moss'], scale: 1.6, shadow: false, sink: -0.02 },
  shrub: { keys: ['shrub_b', 'shrub_c'], scale: 0.75 },
  grass: { keys: ['grass_clump_a', 'grass_clump_b'], scale: 1, shadow: false },
  quiver: { keys: ['quiver_tree'], scale: 0.75 },
  rooibos: { keys: ['rooibos'], scale: 1.0, variants: true },
  searsia: { keys: ['searsia'], scale: 0.85, variants: true },
  othonna: { keys: ['othonna'], scale: 1.0, variants: true },
  succulent: { keys: ['succulent'], scale: 1.15, variants: true, shadow: false },
  didelta: { keys: ['didelta'], scale: 0.8, variants: true },
}

const baseSpecies = (sp: string) => sp.replace(/_lo$/, '')

interface Placement { x: number; y: number; z: number; rot: number; scale: number; tilt?: number; stretch?: [number, number, number]; surveyed?: SurveyedTree }

interface ModelOptions {
  variants?: boolean
  castShadow?: boolean
  radialNormals?: number
  grade?: { sat: number; gain: number; tint?: string }
  tree?: boolean
  clearFootprint?: boolean
}

async function instanceModel(key: string, placements: Placement[][], opts: ModelOptions, multisample: boolean,
  renderer?: THREE.WebGLRenderer, mobile?: MobileScatter, clears?: ClearsPlanting): Promise<THREE.Group> {
  const quiverLOD = (mobile?.low || mobile?.phone) && key === 'quiver_tree'
  const treeLOD = mobile && opts.tree && opts.castShadow && modelLodKey(key, 50) !== modelLodKey(key, 15)
  const level = mobile ? (mobile.low && !treeLOD ? 15 : 50) : undefined
  const [loaded, lower] = await Promise.all([
    loadModelLod(key, level),
    quiverLOD && mobile?.low ? loadModelLod(key, 5) : treeLOD || quiverLOD ? loadModelLod(key, 15) : null,
  ])
  const rockSet = key.startsWith('rock_moss_')
  const root = mobile && !lower && !opts.variants && !opts.radialNormals && !rockSet
    ? batchByCluster(loaded.clone(true), () => key, { decodeAssets: true })
    : loaded
  const group = new THREE.Group()
  group.name = `scatter:${key}`
  // Small bed scans often share just two materials across a dozen variant parts.
  // Bake their placements together, keeping every authored variant and its textures.
  const mergeBedPlants = (mobile?.low || mobile?.phone) && opts.variants && !opts.tree
  const names: string[] = opts.variants ? variantNames(root) : []
  if (rockSet) {
    root.traverse((node) => {
      if (/^rock_moss_set_\d+_rock\d+$/.test(node.name)) names.push(node.name)
    })
    if (mobile?.low && names.length > 1) {
      // One scan per palette entry keeps the phone batch to one draw per material.
      names.splice(0, names.length, names[Math.floor(names.length * 0.6)])
    }
  }
  const buckets: { prefix?: string; list: Placement[] }[] = names.length
    ? names.map((prefix) => ({ prefix, list: [] }))
    : [{ list: placements.flat() }]
  if (names.length) for (const list of placements) list.forEach((p, i) => {
    const offset = rockSet ? Math.floor((p.rot / (2 * Math.PI)) * names.length) : 0
    buckets[(i + offset) % names.length].list.push(p)
  })
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3(), e = new THREE.Euler()
  for (const b of buckets) {
    if (!b.list.length) continue
    const parts = modelParts(root, b.prefix)
    const lowerParts = lower && lower !== loaded ? modelParts(lower, b.prefix) : []
    // variant nodes keep their original x offset inside the glb; recentre each variant on its own trunk
    const box = new THREE.Box3()
    for (const p of parts) { const gb = p.geometry.boundingBox ?? (p.geometry.computeBoundingBox(), p.geometry.boundingBox!); box.union(gb.clone().applyMatrix4(p.matrix)) }
    if (box.isEmpty()) continue
    const centre = box.getCenter(new THREE.Vector3())
    const recentre = new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z)
    const allParts = [...parts, ...lowerParts]
    const transforms = b.list.map((pl) => {
      e.set(pl.tilt ?? 0, pl.rot, 0)
      q.setFromEuler(e)
      if (pl.stretch) s.fromArray(pl.stretch).multiplyScalar(pl.scale)
      else s.setScalar(pl.scale)
      return new THREE.Matrix4().compose(t.set(pl.x, pl.y, pl.z), q, s).multiply(recentre)
    }).filter((matrix) => !clears || allParts.every((part) =>
      clears(part.geometry, m4.multiplyMatrices(matrix, part.matrix))))
    if (!transforms.length) continue
    for (const [partIndex, p] of parts.entries()) {
      let geo = p.geometry
      if (opts.radialNormals && (p.material as THREE.MeshStandardMaterial).alphaTest > 0) geo = radialize(geo, p.matrix, centre, opts.radialNormals)
      const pm = p.material as THREE.MeshStandardMaterial
      const leaf = !rockSet && key !== 'moss' &&
        (pm.alphaTest > 0 || /^(didelta_spinosa|cheiridopsis_succulent)$/.test(pm.name))
      const mat = opts.grade ? gradedMaterial(pm, opts.grade) : leaf ? scanLeafMaterial(pm, multisample) : p.material
      if (leaf) geo = withFoliageFlex(geo, p.matrix)
      if (mergeBedPlants) {
        for (const matrix of transforms) {
          const mesh = new THREE.Mesh(geo, mat)
          mesh.name = p.name
          mesh.castShadow = opts.castShadow ?? true
          mesh.receiveShadow = true
          mesh.matrixAutoUpdate = false
          mesh.matrix.multiplyMatrices(matrix, p.matrix)
          group.add(mesh)
        }
        continue
      }
      const im = renderer
        ? createInstanceBatch(geo, mat, transforms.length, renderer)
        : new THREE.InstancedMesh(geo, mat, transforms.length)
      im.name = `${key}:${p.name}`
      im.castShadow = opts.castShadow ?? true
      im.receiveShadow = true
      transforms.forEach((matrix, i) => im.setMatrixAt(i, m4.multiplyMatrices(matrix, p.matrix)))
      if (isInstanceBatch(im)) {
        const lowerPart = lowerParts[partIndex]
        if (lowerPart?.name === p.name && lowerPart.matrix.equals(p.matrix)) {
          let lowerGeo = opts.radialNormals && pm.alphaTest > 0
            ? radialize(lowerPart.geometry, p.matrix, centre, opts.radialNormals)
            : lowerPart.geometry
          if (leaf) lowerGeo = withFoliageFlex(lowerGeo, lowerPart.matrix)
          im.addLOD(instanceGeometry(lowerGeo), mat, quiverLOD && mobile?.low ? 25 : quiverLOD ? 18 : mobile?.low ? 32 : 48)
          const lod = im.LODinfo.render.levels[1].object
          lod.name = im.name + ' (distance LOD)'
          lod.receiveShadow = true
          releaseInstanceIndex(lod, mobile!.renderer)
          // Use a fixed LOD in sun space so orbiting never invalidates the cached shadow map.
          if (im.castShadow) im.addShadowLOD(im.geometry)
        }
        if (transforms.length >= 12 || (!mobile && transforms.length > 1)) im.computeBVH()
      } else im.instanceMatrix.needsUpdate = true
      im.computeBoundingSphere()
      group.add(im)
    }
  }
  return mergeBedPlants ? batchByCluster(group, () => key, { decodeAssets: true, keepPartBounds: mobile?.phone }) : group
}

const scanLeafMaterials = new WeakMap<THREE.MeshStandardMaterial, Map<boolean, THREE.MeshStandardMaterial>>()
function scanLeafMaterial(source: THREE.MeshStandardMaterial, multisample: boolean): THREE.MeshStandardMaterial {
  let variants = scanLeafMaterials.get(source)
  if (!variants) { variants = new Map(); scanLeafMaterials.set(source, variants) }
  const cached = variants.get(multisample)
  if (cached) return cached
  const material = source.clone()
  material.userData.foliageCoverage = source.alphaTest > 0
  material.alphaToCoverage = material.userData.foliageCoverage && multisample
  material.alphaHash = source.alphaTest > 0 && !multisample
  material.onBeforeCompile = (shader) => {
    addFoliageWind(shader, 0.043)
    addLeafTransmission(shader)
    addLeafCoverage(shader)
  }
  material.customProgramCacheKey = () => 'scanned-leaves'
  variants.set(multisample, material)
  return material
}

function withFoliageFlex(source: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const geo = instanceGeometry(source)
  const position = geo.getAttribute('position')
  const e = matrix.elements
  const vertical = new THREE.Vector3(e[1], e[5], e[9]).normalize()
  const vertex = new THREE.Vector3()
  const flex = new Float32Array(position.count)
  let base = Infinity, tip = -Infinity
  for (let i = 0; i < position.count; i++) {
    const height = vertex.fromBufferAttribute(position, i).dot(vertical)
    flex[i] = height
    base = Math.min(base, height)
    tip = Math.max(tip, height)
  }
  const height = Math.max(0.01, tip - base)
  for (let i = 0; i < flex.length; i++) flex[i] = (flex[i] - base) ** 2 / height
  geo.setAttribute('foliageFlex', new THREE.BufferAttribute(flex, 1))
  return geo
}

/** colour-graded clone of a model material (e.g. turn warm sandstone into grey granite) */
const gradeCache = new WeakMap<THREE.MeshStandardMaterial, Map<string, THREE.Material>>()
function gradedMaterial(src: THREE.MeshStandardMaterial, g: { sat: number; gain: number; tint?: string }): THREE.Material {
  const key = JSON.stringify(g)
  let grades = gradeCache.get(src)
  if (!grades) gradeCache.set(src, grades = new Map())
  let m = grades.get(key) as THREE.MeshStandardMaterial | undefined
  if (!m) {
    m = src.clone()
    const tint = new THREE.Color(g.tint ?? '#ffffff')
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uSat = { value: g.sat }
      sh.uniforms.uGain = { value: g.gain }
      sh.uniforms.uTint = { value: tint }
      sh.fragmentShader = 'uniform float uSat;\nuniform float uGain;\nuniform vec3 uTint;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, uSat) * uGain * uTint;`)
    }
    m.customProgramCacheKey = () => 'grade' + key
    grades.set(key, m)
  }
  return m
}

/** blend foliage normals toward "away from the trunk" for soft, volumetric canopy shading */
function radialize(geo: THREE.BufferGeometry, mat: THREE.Matrix4, centre: THREE.Vector3, k: number): THREE.BufferGeometry {
  const g = geo.clone()
  const pos = g.getAttribute('position'), nrm = g.getAttribute('normal')
  if (!nrm) return g
  const v = new THREE.Vector3(), n = new THREE.Vector3(), inv = new THREE.Matrix3().getNormalMatrix(mat)
  const invMat = mat.clone().invert()
  const c = centre.clone().applyMatrix4(invMat), rad = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    rad.set(v.x - c.x, (v.y - c.y) * 0.35 + 0.4, v.z - c.z).normalize()
    n.fromBufferAttribute(nrm, i).applyMatrix3(inv).normalize()
    n.lerp(rad, k).normalize()
    nrm.setXYZ(i, n.x, n.y, n.z)
  }
  nrm.needsUpdate = true
  return g
}

// ---------------------------------------------------------------------------------------------

interface MobileScatter { renderer: THREE.WebGLRenderer; low: boolean; phone: boolean }

export interface VegetationOpts {
  ground: GroundFn
  lawnAt: (x: number, z: number) => number | boolean
  imagery?: TerrainImagery
  backdropGround?: GroundFn
  /** areas that must stay clear (house footprint, platforms) */
  clear: V2[][]
  /** Highest point of the architecture for canopy clearance. */
  roofHeight?: number
  /** exterior stairs and paved surfaces that low planting must clear */
  circulation?: V2[][]
  forestScale: number
  /** Alpha-to-coverage requires a multisampled scene buffer. */
  foliageMSAA: boolean
  grassCount: number
  renderer?: THREE.WebGLRenderer
  mobile?: MobileScatter
  movingView?: (camera: THREE.Camera) => boolean
  rng?: number
  /** exterior camera stations: forest trees keep a clear radius around them so no crown fills the frame */
  stations?: V2[]
  exteriorViews?: readonly ViewSpec[]
  stream?: {
    pause: () => Promise<boolean>
    register: (root: THREE.Group, part?: THREE.Group) => Promise<boolean>
  }
}

export async function buildVegetation(site: SiteSpec, o: VegetationOpts): Promise<THREE.Group> {
  const group = new THREE.Group()
  group.name = 'vegetation'
  const stream = o.stream
  const rnd = mulberry(o.rng ?? 11)
  const coast = makeCoast(site)
  const boundary = site.boundary
  const onLot = (x: number, z: number) => !boundary || pointInPoly(x, z, boundary)
  const compact = !!o.mobile?.low
  const renderer = o.renderer ?? o.mobile?.renderer
  const treeClear = plantingClearance(o.clear, o.roofHeight)
  const paths = (site.paths ?? []).map((path) => {
    const [left, right] = pathSides(path.pts, path.width / 2)
    return [...left, ...right.reverse()]
  })
  const bedClear = plantingClearance([...o.clear, ...paths, ...(o.circulation ?? [])])
  let scrubParents: Placement[] = []
  const models = new Map<string, { key: string; placements: Placement[][]; options: ModelOptions }>()
  const queueModel = (key: string, placements: Placement[], options: ModelOptions) => {
    if (!placements.length) return
    const id = key + JSON.stringify(options)
    const entry = models.get(id)
    if (!entry) models.set(id, { key, placements: [placements], options })
    else if (o.mobile) entry.placements[0].push(...placements)
    // Full-detail beds used to restart the authored variant order in each group.
    else entry.placements.push(placements)
  }

  // --- specimen trees + forest ring
  const bySpecies = new Map<TreeSpec['species'], Placement[]>()
  const add = (sp: TreeSpec['species'], p: Placement) => { const l = bySpecies.get(sp) ?? []; l.push(p); bySpecies.set(sp, l) }
  const lite = o.forestScale < 1
  const nearDetail = lite ? 'mobile' : 'near'
  const hasLo = (sp: string) => sp === 'fir_big' || sp === 'pine_big' || sp === 'tree_small'
  const liteOf = (sp: TreeSpec['species']) => (lite && hasLo(sp) ? (`${sp}_lo` as TreeSpec['species']) : sp)
  const trees = site.trees ?? (boundary && !site.beds?.length
    ? scatterInPoly(boundary, 0.018, mulberry(24), 48).filter(([x, z]) =>
        !o.clear.some((poly) => nearPoly(x, z, poly, 2.5)) &&
        boundary.every((p, i, poly) => segmentDistance(x, z, p, poly[(i + 1) % poly.length]) > 1.5))
      .slice(0, 7).map(([x, z]): TreeSpec => ({ x, z, species: 'tree_small', scale: 0.65 }))
    : [])
  for (const t of trees) if (onLot(t.x, t.z)) add(liteOf(t.species), { x: t.x, y: o.ground(t.x, t.z) - 0.05, z: t.z, rot: THREE.MathUtils.degToRad(t.rot ?? rnd() * 360), scale: t.scale ?? 1 })
  if (site.forest) {
    const backdropGround = o.backdropGround ?? o.ground
    const sea = oceanLevel(site)
    const canopy = o.imagery?.canopy.filter(({ x, z, radius }) => {
      const distance = Math.hypot(x, z)
      if (distance < 52 || distance > 465 || o.stations?.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 19 + radius)) return false
      if (coast && (isStreet(coast, x, z, 4 + radius) || coast.shore(coast.across(x, z)) - coast.along(x, z) < 54)) return false
      return backdropGround(x, z) > sea + 10 && outsideGarden(site, o, x, z, radius + 2, 0.08)
    }) ?? []
    const used = new Set<Canopy>()
    const n = Math.round(site.forest.count * o.forestScale)
    let placed = 0, guard = 0
    while (placed < n && guard++ < n * 20) {
      const a = rnd() * Math.PI * 2
      const r = site.forest.inner + Math.pow(rnd(), 1.5) * (site.forest.outer - site.forest.inner) // denser near the clearing edge
      const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.85 - 4
      if (!onLot(x, z)) continue
      // keep the view from the front open: thin the ring in a cone toward +z
      if (z > 10 && Math.abs(x) < z * 0.9 && rnd() < 0.75) continue
      if (o.stations?.some(([sx, sz]) => (x - sx) ** 2 + (z - sz) ** 2 < 17 * 17)) continue
      const sp: TreeSpec['species'] = site.forest.species[Math.floor(rnd() * site.forest.species.length)]
      const lo = hasLo(sp) || PROC_SPECIES[sp] || isSpecimenTree(sp) ? `${sp}_lo` : sp
      const placement = { x, y: o.ground(x, z) - 0.1, z, rot: rnd() * Math.PI * 2, scale: 0.75 + rnd() * 0.55 }
      let measured: Canopy | undefined
      if (placed % 4 !== 0 && (isSpecimenTree(sp) || CONIFER_SPECIES[lo])) {
        const reach = placed % 3 === 0 ? 3.4 : 1.65
        let closest = 135 ** 2
        for (const candidate of canopy) {
          const span = (candidate.x - x * reach) ** 2 + (candidate.z - z * reach) ** 2
          if (span >= closest || used.has(candidate)) continue
          closest = span
          measured = candidate
        }
      }
      if (measured) {
        used.add(measured)
        add(lo as TreeSpec['species'], { ...placement, x: measured.x, z: measured.z,
          y: backdropGround(measured.x, measured.z) - 0.18,
          surveyed: { height: measured.height, radius: measured.radius, variantAnchor: [x, z] } })
      } else add(lo as TreeSpec['species'], placement)
      placed++
    }
  }
  for (const [sp, list] of bySpecies) {
    if (stream && !await stream.pause()) return group
    const far = sp.endsWith('_lo')
    if (CONIFER_SPECIES[sp]) {
      const trees = instanceConifers(sp, list, !compact || !far, o.foliageMSAA, rnd, treeClear)
      if (far) trees.traverse((object) => { object.userData.forestInstances = true })
      group.add(trees)
      continue
    }
    const base = baseSpecies(sp)
    if (isSpecimenTree(base)) {
      // Pine and gum previously used the scatter PRNG for instance tint. Keep
      // their three draws per tree so existing bed and rock placements repeat.
      const tintRng = base === 'stonePine' || base === 'eucalyptus' ? rnd : undefined
      const trees = instanceSpecimenTrees(base, list, far ? 'forest' : lite ? 'mobile' : 'specimen', o.foliageMSAA, tintRng, treeClear)
      if (far) trees.traverse((object) => { object.userData.forestInstances = true })
      group.add(trees)
      continue
    }
    if (base === 'chaparral' && far && coast) {
      scrubParents = list
      // The authored planting uses the same random sequence across the different scatter tiers.
      for (const _ of list) { rnd(); rnd(); rnd() }
      continue
    }
    if (PROC_SPECIES[base]) {
      const plants = instanceProc(base, list, far ? 'far' : nearDetail, (!compact && base !== 'chaparral') || !far, o.foliageMSAA, rnd, treeClear)
      if (far) plants.userData.horizonFoliage = true
      group.add(plants)
      continue
    }
    queueModel(sp, list, { variants: true, castShadow: !compact || !far, radialNormals: sp.startsWith('tree_small') ? 0.5 : 0.62, tree: true, clearFootprint: true })
  }

  const bedContacts: Placement[] = []
  let groundedShrubs: Placement[] = []
  let rubble: Placement[] = []
  // --- planting beds
  for (const bed of site.beds ?? []) {
    if (stream && !await stream.pause()) return group
    const bedDensity = o.forestScale === 1 ? 1.26 : compact ? 1.06 : 1.14
    const pts = scatterInPoly(bed.poly, bed.density * bedDensity, rnd)
    const plants = new Map<string, Placement[]>()
    for (const [x, z] of pts) {
      // keep foliage out of the walls and off the decks: plants grow at least 45 cm from the house / platforms
      if (!onLot(x, z) || o.clear.some((poly) => nearPoly(x, z, poly, 0.45))) continue
      const kind = bed.plants[Math.floor(rnd() * bed.plants.length)]
      const pl: Placement = { x, y: o.ground(x, z), z, rot: rnd() * Math.PI * 2, scale: 0.72 + rnd() * 0.60 }
      if (!o.circulation?.some((poly) => nearPoly(x, z, poly, 0.55)) &&
        !paths.some((poly) => nearPoly(x, z, poly, 0.55))) {
        bedContacts.push({ ...pl, scale: pl.scale * (kind === 'grassPlume' ? 0.29 : 0.40) })
      }
      const l = plants.get(kind) ?? []; l.push(pl); plants.set(kind, l)
    }
    for (const [kind, list] of plants) {
      if (kind === 'grassPlume') {
        const clumps = makeGrassClumps(list, rnd, bedClear, compact, o.mobile?.phone && !compact ? o.mobile.renderer : undefined)
        if (clumps) group.add(clumps)
        continue
      }
      const def = PLANTS[kind]
      if (!def) continue
      if (def.proc) {
        const plants = list.map((pl) => ({ ...pl, scale: pl.scale * def.scale, y: pl.y + (def.sink ?? 0) }))
        group.add(instanceProc(def.proc, plants, nearDetail, def.shadow ?? true, o.foliageMSAA, rnd, bedClear))
        continue
      }
      const keyOf = () => def.keys[Math.floor(rnd() * def.keys.length)]
      // split the list over the variants of the plant palette so beds are not repetitive
      const byKey = new Map<string, Placement[]>()
      for (const pl of list) { const k = keyOf(); const l = byKey.get(k) ?? []; l.push({ ...pl, scale: pl.scale * def.scale, y: pl.y + (def.sink ?? 0) }); byKey.set(k, l) }
      for (const [k, l] of byKey) queueModel(k, l, { variants: def.variants, castShadow: def.shadow ?? true, radialNormals: def.radial, clearFootprint: true })
    }
    // rocks: half-buried boulders, bigger ones toward the bed's centre
    if (bed.rocks) {
      const rocks = scatterInPoly(bed.poly, Math.min(1, bed.rocks / 18), rnd).slice(0, bed.rocks)
      const keys = ['rock_moss_1', 'rock_moss_2', 'stone', 'rock_moss_1', 'rock_moss_2']
      const byKey = new Map<string, Placement[]>()
      rocks.forEach(([x, z], i) => {
        if (!onLot(x, z)) return
        const k = keys[i % keys.length]
        const sc = (k.startsWith('rock_moss') ? 0.34 : 0.8) * (0.6 + rnd() * 0.6)
        const placement = { x, y: o.ground(x, z) - 0.24 * sc, z, rot: rnd() * Math.PI * 2, scale: sc, tilt: (rnd() - 0.5) * 0.25 }
        if (compact && k === 'stone') return // the gravel surface carries the smallest pebbles
        const list = byKey.get(k) ?? []
        list.push(placement)
        byKey.set(k, list)
      })
      for (const [k, list] of byKey) queueModel(k, list, { castShadow: true, grade: ROCK_GRADE, clearFootprint: true })
    }
  }
  // loose rock clusters on the lawn
  for (const c of site.rocks ?? []) {
    const list: Placement[] = []
    for (let i = 0; i < c.n; i++) {
      const a = rnd() * Math.PI * 2, r = rnd() * c.r
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r
      if (!onLot(x, z) || o.clear.some((poly) => nearPoly(x, z, poly, 0.35))) continue
      list.push({ x, y: o.ground(x, z) - 0.06, z, rot: rnd() * 6.28, scale: 0.35 + rnd() * 0.35 })
    }
    queueModel(rnd() < 0.5 ? 'rock_moss_1' : 'rock_moss_2', list, { castShadow: true, grade: ROCK_GRADE, clearFootprint: true })
  }
  // On low, the terrain shader supplies distant rock and chaparral cover.
  if (coast && !compact) {
    if (stream && !await stream.pause()) return group
    const { outcrops, boulders } = hillsideRocks(site, o, coast)
    rubble = [...outcrops, ...boulders]
    if (rubble.length) group.add(instanceHillsideRocks(outcrops, boulders))
    const scrubRng = mulberry((o.rng ?? 11) + 1281)
    const patches = scrubPatches(site, o, coast, [...scrubParents, ...rubble], scrubRng)
    const far: Placement[] = [], shrubs: Placement[] = []
    for (const patch of patches) {
      if (o.exteriorViews?.some(({ pos }) => Math.hypot(patch.x - pos[0], patch.y - pos[1], patch.z - pos[2]) < 35)) {
        if (shrubs.length < 68) shrubs.push(patch)
      } else far.push(patch)
    }
    if (far.length) {
      const cover = instanceScrub(far, o.foliageMSAA, scrubRng)
      cover.userData.horizonFoliage = true
      group.add(cover)
    }
    if (shrubs.length) {
      const cover = instanceProc('chaparral', shrubs, 'mobile', false, o.foliageMSAA, scrubRng, bedClear)
      cover.userData.horizonFoliage = true
      group.add(cover)
    }
    groundedShrubs = shrubs.filter(({ x, z }) => Math.hypot(x, z) < 53)
  }
  if (rubble.length || groundedShrubs.length || bedContacts.length) {
    group.add(landscapeContacts(o.ground, rubble, [...groundedShrubs, ...bedContacts]))
  }
  // One plant that fails to load must not stop the rest of the planting.
  if (renderer) batchProceduralPlants(group, renderer, !o.mobile, o.movingView)
  if (stream && !await stream.register(group)) return group
  const entries = [...models.values()]
  const width = stream ? 2 : Math.max(1, entries.length)
  for (let i = 0; i < entries.length; i += width) {
    if (stream && !await stream.pause()) break
    const settled = await Promise.allSettled(entries.slice(i, i + width).map(({ key, placements, options }) =>
      instanceModel(key, placements, options, o.foliageMSAA, renderer, o.mobile,
        options.clearFootprint ? options.tree ? treeClear : bedClear : undefined)))
    for (const result of settled) {
      if (result.status === 'rejected') console.warn('planting: skipped a plant group', result.reason)
      else if (!stream) group.add(result.value)
      else await stream.register(group, result.value)
    }
  }
  return group
}

/** Coalesce identical seeded variants across beds before building per-instance culling trees. */
function batchProceduralPlants(group: THREE.Group, renderer: THREE.WebGLRenderer, fullDetail: boolean,
  movingView?: VegetationOpts['movingView']): void {
  const variants = new Map<string, THREE.InstancedMesh[]>()
  group.traverse((o) => {
    const mesh = o as THREE.InstancedMesh
    if (!mesh.isInstancedMesh || mesh.userData.ownsBatchGeometry) return
    const mat = mesh.material as THREE.Material
    const horizon = mesh.userData.horizonFoliage || mesh.parent?.userData.horizonFoliage || mesh.userData.forestInstances
    const key = `${mesh.geometry.id}:${mat.id}:${mesh.castShadow}:${mesh.receiveShadow}:${Boolean(horizon)}:${Boolean(mesh.userData.forestInstances)}`
    const list = variants.get(key) ?? []
    list.push(mesh)
    variants.set(key, list)
  })
  const matrix = new THREE.Matrix4(), color = new THREE.Color()
  for (const list of variants.values()) {
    const first = list[0]
    const count = list.reduce((sum, mesh) => sum + mesh.count, 0)
    const batch = createInstanceBatch(first.geometry, first.material as THREE.Material, count, renderer)
    batch.name = first.name || first.parent?.name || 'plants'
    batch.castShadow = first.castShadow
    batch.receiveShadow = first.receiveShadow
    batch.userData.forestInstances = !!first.userData.forestInstances
    batch.userData.horizonFoliage = list.every((mesh) =>
      mesh.userData.horizonFoliage || mesh.parent?.userData.horizonFoliage || mesh.userData.forestInstances)
    if (movingView && batch.userData.horizonFoliage) {
      const position = new THREE.Vector3(), eye = new THREE.Vector3()
      const transform = new THREE.Matrix4()
      batch.onFrustumEnter = (id, camera) => {
        if (!movingView(camera)) return true
        batch.getMatrixAt(id, transform)
        const scale = Math.hypot(transform.elements[4], transform.elements[5], transform.elements[6])
        position.setFromMatrixPosition(transform)
        // Match the mask on bark and crown batches that share this placement.
        const seed = Math.abs(Math.sin(position.x * 12.9898 + position.z * 78.233) * 43758.5453) % 1
        position.applyMatrix4(batch.matrixWorld)
        eye.setFromMatrixPosition(camera.matrixWorld)
        const pixels = 2.5 * scale * renderer.domElement.height * camera.projectionMatrix.elements[5] / Math.max(position.distanceTo(eye), 1)
        return seed < 0.60 + 0.40 * THREE.MathUtils.smoothstep(pixels, 22, 72)
      }
    }
    let index = 0
    for (const mesh of list) {
      for (let i = 0; i < mesh.count; i++, index++) {
        mesh.getMatrixAt(i, matrix)
        batch.setMatrixAt(index, matrix)
        if (mesh.instanceColor) {
          mesh.getColorAt(i, color)
          batch.setColorAt(index, color)
        }
      }
      mesh.removeFromParent()
      mesh.dispose()
    }
    batch.computeBoundingSphere()
    if (count >= 12 || (fullDetail && count > 1)) batch.computeBVH({ margin: 0.15 })
    group.add(batch)
  }
}

function outsideGarden(site: SiteSpec, o: VegetationOpts, x: number, z: number, radius: number, maxTurf = 0.08) {
  if (Number(o.lawnAt(x, z)) > maxTurf || o.clear.some((p) => nearPoly(x, z, p, radius + 0.8))) return false
  if (o.circulation?.some((p) => nearPoly(x, z, p, radius))) return false
  if (site.beds?.some((b) => nearPoly(x, z, b.poly, radius))) return false
  return !site.paths?.some((p) => p.pts.some((b, i) =>
    i > 0 && segmentDistance(x, z, p.pts[i - 1], b) < p.width * 0.5 + radius))
}

function hillsideRocks(site: SiteSpec, o: VegetationOpts, coast: Coast) {
  const outcrops: Placement[] = [], boulders: Placement[] = []
  const rnd = mulberry((o.rng ?? 11) + 3514)
  const sea = oceanLevel(site)
  const eyes = (o.exteriorViews ?? []).filter(({ id }) => id !== 'aerial').map(({ pos, target, fov }) => {
    const eye = new THREE.PerspectiveCamera(fov ?? 50, 1, 0.05, 300)
    eye.position.set(...pos)
    eye.lookAt(...target)
    eye.updateMatrixWorld()
    return eye
  })
  const projected = new THREE.Vector3()
  const safe = (x: number, y: number, z: number, radius: number) => {
    if (y < sea + 3.5 || isStreet(coast, x, z, radius) || !outsideGarden(site, o, x, z, radius)) return false
    return !eyes.some((eye) => {
      if (Math.hypot(x - eye.position.x, z - eye.position.z) < 25 + radius) return true
      projected.set(x, y, z).project(eye)
      return projected.z > -1 && projected.z < 1 && Math.abs(projected.x) < 1.14 &&
        projected.y < -0.22 && projected.y > -1.13
    })
  }
  const slopeAt = (x: number, z: number) => Math.hypot(o.ground(x + 1, z) - o.ground(x - 1, z),
    o.ground(x, z + 1) - o.ground(x, z - 1)) * 0.5
  const add = (x: number, z: number, scale: number, sink: number): Placement => ({
    x, y: o.ground(x, z) - sink * scale, z, scale,
    rot: rnd() * Math.PI * 2, tilt: (rnd() - 0.5) * 0.41,
    stretch: [0.7 + rnd() * 0.7, 0.7 + rnd() * 0.7, 0.7 + rnd() * 0.7],
  })

  // Outcrops interrupt the bank in a few groups. Several loose stones collect below each face.
  for (const across of [-48, -3, 42]) {
    for (let attempt = 0; attempt < 22; attempt++) {
      const u = across + (rnd() - 0.5) * 35
      const [x, z] = coast.point(u, coast.shore(u) - 65 - rnd() * 34)
      if (slopeAt(x, z) < 0.23 || gullyAt(u + coast.phase * 4, coast.along(x, z)) > 0.44 ||
        !safe(x, o.ground(x, z), z, 3.1)) continue
      if (outcrops.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < 22 ** 2)) continue
      outcrops.push(add(x, z, 1.5 + rnd() * 1.5, 0.16))
      for (let j = 0; j < 6; j++) {
        const [bx, bz] = coast.point(u + (rnd() - 0.5) * 11, coast.along(x, z) + 1.6 + rnd() ** 1.5 * 6.3)
        if (!safe(bx, o.ground(bx, bz), bz, 1.7)) continue
        boulders.push(add(bx, bz, 0.21 + rnd() ** 1.7 * 0.74, 0.12))
      }
      break
    }
  }
  return { outcrops, boulders }
}

// An irregular, low-poly sandstone ledge. Instance size, bedding tilt, colour and
// partial burial turn the same geometry into an outcrop or loose fragments.
const hillsideRockMaterial = new THREE.MeshStandardMaterial({ color: '#8a7a67', roughness: 1, vertexColors: true })

function instanceHillsideRocks(outcrops: Placement[], scree: Placement[]): THREE.InstancedMesh {
  const geometry = new THREE.IcosahedronGeometry(1, 1)
  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const k = 0.9 + 0.14 * Math.sin(x * 8.9 + y * 5.1 + z * 11.4)
    const bedding = Math.round(y * 3.2) / 3.2
    position.setXYZ(i, x * k + bedding * 0.19, bedding, z * k)
    colors.fill(0.83 + 0.17 * Math.cos(bedding * 5.8 + x * 1.7), 3 * i, 3 * i + 3)
  }
  geometry.computeVertexNormals()
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const rocks = new THREE.InstancedMesh(geometry, hillsideRockMaterial, outcrops.length + scree.length)
  const matrix = new THREE.Matrix4(), position3 = new THREE.Vector3(), scale = new THREE.Vector3()
  const orientation = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ')
  const color = new THREE.Color()
  for (const [i, rock] of [...outcrops, ...scree].entries()) {
    const [sx, sy, sz] = rock.stretch ?? [1, 1, 1]
    orientation.setFromEuler(euler.set(rock.tilt ?? 0, rock.rot, (sx - sz) * 0.27))
    scale.set(sx, sy * 0.58, sz * 0.72).multiplyScalar(rock.scale)
    matrix.compose(position3.set(rock.x, rock.y, rock.z), orientation, scale)
    rocks.setMatrixAt(i, matrix)
    const shade = 0.85 + 0.18 * Math.sin(rock.rot * 2.7)
    rocks.setColorAt(i, color.setRGB(shade * 1.06, shade, shade * 0.94))
  }
  rocks.receiveShadow = true
  rocks.name = 'sandstone outcrops and scree'
  rocks.userData.ownsBatchGeometry = true
  rocks.userData.horizonFoliage = true
  return rocks
}

const rockShade = new THREE.MeshBasicMaterial({
  color: '#27241c', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true,
  polygonOffsetFactor: -2, polygonOffsetUnits: -2,
})

function landscapeContacts(ground: GroundFn, rocks: Placement[], shrubs: Placement[]) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const sides = 8
  const add = (p: Placement, spread: number, opacity: number) => {
    const start = positions.length / 3
    positions.push(p.x, ground(p.x, p.z) + 0.04, p.z)
    colors.push(1, 1, 1, opacity)
    for (const radius of [0.72, 1.4]) for (let i = 0; i < sides; i++) {
      const a = -i * Math.PI * 2 / sides
      const x = p.x + Math.cos(a) * radius * p.scale * spread
      const z = p.z + Math.sin(a) * radius * p.scale * spread
      positions.push(x, ground(x, z) + 0.04, z)
      colors.push(1, 1, 1, radius < 1 ? opacity / 2 : 0)
    }
    for (let i = 0; i < sides; i++) {
      const a = start + 1 + i, b = start + 1 + (i + 1) % sides
      indices.push(start, a, b, a, a + sides, b, b, a + sides, b + sides)
    }
  }
  for (const rock of rocks) add(rock, 1.6, 0.54)
  for (const shrub of shrubs) add(shrub, 0.8, 0.38)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  const mesh = new THREE.Mesh(geometry, rockShade)
  mesh.name = 'landscape contact shade'
  mesh.userData.ownsBatchGeometry = true
  return mesh
}

function scrubPatches(site: SiteSpec, o: VegetationOpts, coast: Coast, parents: Placement[], rnd: () => number): Placement[] {
  const patches: Placement[] = []
  const sea = oceanLevel(site)
  const groups = [...parents]
  const entry = site.slope?.grading?.length && o.exteriorViews?.find((view) => view.id === 'front')
  const approach: [V2, V2] | null = entry ? [[entry.target[0], entry.target[2]], [
    entry.pos[0], entry.pos[2],
  ]] : null
  const limit = o.mobile?.low ? 149 : 185
  for (let z = -limit; z <= limit; z += 8) for (let x = -limit; x <= limit; x += 8) {
    const dx = x + (rnd() - 0.5) * 7, dz = z + (rnd() - 0.5) * 7
    const r = Math.hypot(dx, dz)
    if (r < 22 || r > limit || o.ground(dx, dz) < sea + 4) continue
    const crossSlope = (o.ground(dx + 2, dz) - o.ground(dx - 2, dz)) / 4
    const downSlope = (o.ground(dx, dz + 2) - o.ground(dx, dz - 2)) / 4
    const slope = Math.hypot(crossSlope, downSlope)
    const moisture = gullyAt(coast.across(dx, dz) + coast.phase * 4, coast.along(dx, dz))
    const shelter = (0.62 + moisture * 1.12) * (1 - 0.76 * THREE.MathUtils.smoothstep(slope, 0.42, 0.97))
    const maskWeight = o.imagery && r > 46 ? THREE.MathUtils.lerp(0.23, 1.2, o.imagery.sample(dx, dz)) : 1
    if (rnd() > (r < 69 ? 0.38 : 0.26) * shelter * maskWeight) continue
    groups.push({ x: dx, y: 0, z: dz, rot: Math.atan2(crossSlope, -downSlope), scale: 0.58 + rnd() * 0.76 + moisture * 0.54 })
  }
  for (const parent of groups) {
    const phase = parent.rot + (rnd() - 0.5) * 1.8, stretch = 0.42 + rnd() * 0.44
    const cos = Math.cos(phase), sin = Math.sin(phase)
    const n = 3 + Math.floor(rnd() * 5)
    for (let i = 0; i < n; i++) {
      const angle = i * 2.39996 + (rnd() - 0.5) * 0.86
      const spread = i === 0 ? 0 : 0.8 + rnd() * 5.3
      const u = Math.cos(angle) * spread, v = Math.sin(angle) * spread * stretch
      const x = parent.x + u * cos - v * sin, z = parent.z + u * sin + v * cos
      if (isStreet(coast, x, z, 1.8)) continue
      const y = o.ground(x, z)
      const size = Math.max(0.52, parent.scale) * (0.50 + rnd() * 1.22)
      // Keep the uphill arrival open across the whole cut, including the banks beside the drive.
      const scale = approach ? Math.min(size, THREE.MathUtils.lerp(0.46, size, THREE.MathUtils.smoothstep(
        segmentDistance(x, z, ...approach), 13, 23))) : size
      if (y < sea + 4.5 || !outsideGarden(site, o, x, z, 1.6 * scale, 0.31)) continue
      if (o.stations?.some(([sx, sz]) => (x - sx) ** 2 + (z - sz) ** 2 < 8 ** 2)) continue
      patches.push({ x, y: y - 0.06, z, rot: rnd() * Math.PI * 2, scale })
    }
  }
  const budget = 760
  return patches.length <= budget ? patches : Array.from({ length: budget }, (_, i) => patches[Math.floor(i * patches.length / budget)])
}

/** Each cached coastal variant shares its instance transforms across bark and foliage. */
function instanceProc(sp: string, list: Placement[], detail: CoastalDetail, castShadow: boolean,
  multisample: boolean, rnd: () => number, clears: ClearsPlanting): THREE.Group {
  const variants = procVariants(sp, detail)
  const g = new THREE.Group()
  g.name = `proc:${sp}${detail === 'far' ? '_lo' : ''}`
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3(), c = new THREE.Color(), yAxis = new THREE.Vector3(0, 1, 0)
  variants.forEach((parts, vi) => {
    const mine = list.filter((_, i) => i % variants.length === vi)
    if (!mine.length) return
    const meshes = parts.map(({ geometry, texture }) => new THREE.InstancedMesh(geometry, procMaterial(texture, multisample), mine.length))
    let count = 0
    for (const pl of mine) {
      q.setFromAxisAngle(yAxis, pl.rot)
      s.setScalar(pl.scale)
      if (detail === 'far') s.y *= 1 + 0.17 * Math.sin(pl.rot * 2)
      t.set(pl.x, pl.y, pl.z)
      m4.compose(t, q, s)
      const k = 0.82 + rnd() * 0.28
      c.setRGB(k * (0.97 + rnd() * 0.06), k, k * (0.95 + rnd() * 0.08))
      if (!parts.every(({ geometry }) => clears(geometry, m4, 0.16))) continue
      for (const mesh of meshes) {
        mesh.setMatrixAt(count, m4)
        mesh.setColorAt(count, c)
      }
      count++
    }
    for (const mesh of meshes) {
      if (!count) { mesh.dispose(); continue }
      mesh.count = count
      mesh.castShadow = castShadow
      mesh.receiveShadow = true
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
      g.add(mesh)
    }
  })
  return g
}

/** procedural conifers: a few seeded variants per species, each an instanced trunk + instanced crown */
const coniferGeoCache = new Map<string, ReturnType<typeof coniferGeometry>[]>()
function instanceConifers(sp: string, list: Placement[], castShadow: boolean, multisample: boolean,
  rnd: () => number, clears: ClearsPlanting): THREE.Group {
  const def = CONIFER_SPECIES[sp]
  // the far forest ring ('_lo') uses the lighter variant: it is only ever seen at a distance
  const detail = sp.endsWith('_lo') ? 0.8 : 1
  const key = `${def.kind}-${def.height}-${detail}`
  let variants = coniferGeoCache.get(key)
  if (!variants) { variants = [1, 2, 3, 4].map((s) => coniferGeometry(s * 31 + def.height, def.kind, def.height, detail)); coniferGeoCache.set(key, variants) }
  const mats = coniferMaterials(def.kind, multisample)
  const g = new THREE.Group()
  g.name = `conifers:${sp}`
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3(), c = new THREE.Color()
  variants.forEach((v, vi) => {
    const mine = list.filter((_, i) => i % variants!.length === vi)
    if (!mine.length) return
    const trunk = new THREE.InstancedMesh(v.trunk, mats.bark, mine.length)
    const crown = new THREE.InstancedMesh(v.foliage, mats.foliage, mine.length)
    let count = 0
    for (const pl of mine) {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pl.rot)
      if (pl.surveyed) {
        if (!v.foliage.boundingBox) v.foliage.computeBoundingBox()
        const { min, max } = v.foliage.boundingBox!
        const radius = 0.25 * (max.x - min.x + max.z - min.z)
        s.set(pl.surveyed.radius / radius, pl.surveyed.height / v.height, pl.surveyed.radius / radius)
      } else s.set(pl.scale * (1 + 0.12 * Math.cos(pl.rot)), pl.scale * (1 + 0.15 * Math.sin(pl.rot)), pl.scale)
      t.set(pl.x, pl.y, pl.z)
      m4.compose(t, q, s)
      // gentle per-tree hue/value variation: blue-green to yellow-green
      c.setHSL(0.24 + (rnd() - 0.5) * 0.05, 0.25 + rnd() * 0.15, 0.78 + rnd() * 0.22)
      if (!clears(v.trunk, m4) || !clears(v.foliage, m4)) continue
      trunk.setMatrixAt(count, m4)
      crown.setMatrixAt(count, m4)
      crown.setColorAt(count++, c)
    }
    if (!count) { trunk.dispose(); crown.dispose(); return }
    for (const im of [trunk, crown]) { im.count = count; im.castShadow = castShadow; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere() }
    if (crown.instanceColor) crown.instanceColor.needsUpdate = true
    g.add(trunk, crown)
  })
  return g
}

function scatterInPoly(poly: V2[], density: number, rnd: () => number, limit = Infinity): V2[] {
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity
  for (const [x, z] of poly) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z) }
  const spacing = 0.55 / Math.sqrt(Math.max(0.05, density))
  const spacingSq = spacing * spacing
  const cells = new Map<number, V2[]>()
  // Leave a border so the neighbouring rows never alias their first/last cells.
  const stride = Math.ceil((maxx - minx) / spacing) + 3
  const out: V2[] = []
  const tries = Math.min(limit * 12, Math.ceil(((maxx - minx) * (maxz - minz)) / (spacing * spacing)) * 6)
  for (let i = 0; i < tries && out.length < limit; i++) {
    const x = minx + rnd() * (maxx - minx), z = minz + rnd() * (maxz - minz)
    if (!pointInPoly(x, z, poly)) continue
    const cell = 1 + Math.floor((x - minx) / spacing) + Math.floor((z - minz) / spacing) * stride
    let close = false
    for (let row = -1; row <= 1 && !close; row++) {
      for (let column = -1; column <= 1 && !close; column++) {
        const points = cells.get(cell + row * stride + column)
        close = points?.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < spacingSq) ?? false
      }
    }
    if (close) continue
    const point: V2 = [x, z]
    const points = cells.get(cell)
    if (points) points.push(point)
    else cells.set(cell, [point])
    out.push(point)
  }
  return out
}

const plumeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })
plumeMaterial.onBeforeCompile = (shader) => {
  addFoliageWind(shader, 0.075)
  addLeafTransmission(shader)
}

function makeGrassClumps(list: Placement[], rnd: () => number, clears: ClearsPlanting, low: boolean,
  renderer?: THREE.WebGLRenderer): THREE.Object3D | null {
  const source = makeGrassClump(Math.floor(rnd() * 1000), low ? { blades: 18, plumes: 7 } : {})
  const geo = withFoliageFlex(source, new THREE.Matrix4())
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion()
  const matrices: THREE.Matrix4[] = []
  for (const p of list) {
    q.setFromEuler(new THREE.Euler(0, p.rot, 0))
    m4.compose(new THREE.Vector3(p.x, p.y - 0.02, p.z), q, new THREE.Vector3(p.scale, p.scale * (0.85 + rnd() * 0.3), p.scale))
    if (clears(geo, m4)) matrices.push(m4.clone())
  }
  if (!matrices.length) { geo.dispose(); return null }
  const im = renderer ? createInstanceBatch(geo, plumeMaterial, matrices.length, renderer)
    : new THREE.InstancedMesh(geo, plumeMaterial, matrices.length)
  matrices.forEach((matrix, i) => im.setMatrixAt(i, matrix))
  if (isInstanceBatch(im) && matrices.length >= 12) im.computeBVH({ margin: 0.15 })
  im.castShadow = true
  im.receiveShadow = true
  im.name = 'grassPlumes'
  im.userData.ownsBatchGeometry = true
  return im
}

/** inside the polygon or within r of one of its edges */
function nearPoly(x: number, z: number, poly: V2[], r: number): boolean {
  if (pointInPoly(x, z, poly)) return true
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i]
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2))
    if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 < r * r) return true
  }
  return false
}
