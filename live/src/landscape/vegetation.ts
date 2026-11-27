import * as THREE from 'three'
import type { SiteSpec, TreeSpec, V2, ViewSpec } from '../model/spec'
import { loadModelLod, modelLodKey, modelParts, variantNames } from '../engine/models'
import { batchByCluster } from '../engine/batch'
import { createInstanceBatch, instanceGeometry, isInstanceBatch } from '../engine/instances'
import { mulberry, pointInPoly } from '../builder/geo'
import { oceanLevel } from './terrain'
import { makeCoast, type Coast } from './coastalSite'
import { instanceScrub } from './scrub'
import type { GroundFn } from './terrain'
import { segmentDistance } from './groundMaterial'
import { makeGrassClump } from './grassClump'
import { CONIFER_SPECIES, coniferGeometry, coniferMaterials } from './conifer'
import { PROC_SPECIES, procMaterial, procVariants } from './coastal'
import type { CoastalDetail } from './coastal'
import { instanceSpecimenTrees, isSpecimenTree } from './specimenTrees'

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

interface Placement { x: number; y: number; z: number; rot: number; scale: number; tilt?: number; stretch?: [number, number, number] }

interface ModelOptions {
  variants?: boolean
  castShadow?: boolean
  radialNormals?: number
  grade?: { sat: number; gain: number; tint?: string }
  tree?: boolean
  mirror?: boolean
  clearFootprint?: boolean
}

async function instanceModel(key: string, place: Placement[], opts: ModelOptions, mobile?: MobileScatter, clear: V2[][] = []): Promise<THREE.Group> {
  const quiverLOD = mobile?.low && key === 'quiver_tree'
  const treeLOD = mobile && opts.tree && opts.castShadow && modelLodKey(key, 50) !== modelLodKey(key, 15)
  const level = mobile ? (mobile.low && !treeLOD ? 15 : 50) : undefined
  const [loaded, lower] = await Promise.all([
    loadModelLod(key, level),
    quiverLOD ? loadModelLod(key, 5) : treeLOD ? loadModelLod(key, 15) : null,
  ])
  const rockSet = key.startsWith('rock_moss_')
  const root = mobile && !lower && !opts.variants && !opts.radialNormals && !rockSet
    ? batchByCluster(loaded.clone(true), () => key, { decodeAssets: true })
    : loaded
  const group = new THREE.Group()
  group.name = `scatter:${key}`
  // Small bed scans often share just two materials across a dozen variant parts.
  // Bake their placements together on low, keeping the authored variants and their textures.
  const mergeBedPlants = mobile?.low && opts.variants && !opts.tree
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
  const buckets: { prefix?: string; list: Placement[] }[] = names.length ? names.map((n) => ({ prefix: n, list: [] as Placement[] })) : [{ list: place }]
  if (names.length) place.forEach((p, i) => {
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
    if (opts.clearFootprint) {
      const size = box.getSize(new THREE.Vector3())
      // The complete scan must clear the wall, including an overhang introduced by tilt.
      const reach = Math.hypot(size.x, size.z) * 0.5 + size.y * 0.18
      b.list = b.list.filter((p) => !clear.some((poly) => nearPoly(p.x, p.z, poly, reach * p.scale + 0.13)))
      if (!b.list.length) continue
    }
    const centre = box.getCenter(new THREE.Vector3())
    const recentre = new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z)
    for (const [partIndex, p] of parts.entries()) {
      let geo = opts.mirror ? mirroredRock(p.geometry) : p.geometry
      if (opts.radialNormals && (p.material as THREE.MeshStandardMaterial).alphaTest > 0) geo = radialize(geo, p.matrix, centre, opts.radialNormals)
      const pm = p.material as THREE.MeshStandardMaterial
      const mat = opts.grade ? gradedMaterial(pm, opts.grade) : p.material
      const im = mergeBedPlants ? null : mobile
        ? createInstanceBatch(geo, mat, b.list.length, mobile.renderer)
        : new THREE.InstancedMesh(geo, mat, b.list.length)
      b.list.forEach((pl, i) => {
        e.set(pl.tilt ?? 0, pl.rot, 0)
        q.setFromEuler(e)
        if (pl.stretch) s.fromArray(pl.stretch).multiplyScalar(pl.scale)
        else s.setScalar(pl.scale)
        t.set(pl.x, pl.y, pl.z)
        m4.compose(t, q, s).multiply(recentre).multiply(p.matrix)
        if (im) im.setMatrixAt(i, m4)
        else {
          const mesh = new THREE.Mesh(geo, mat)
          mesh.name = p.name
          mesh.castShadow = opts.castShadow ?? true
          mesh.receiveShadow = true
          mesh.matrixAutoUpdate = false
          mesh.matrix.copy(m4)
          group.add(mesh)
        }
      })
      if (!im) continue
      im.name = `${key}:${p.name}`
      im.castShadow = opts.castShadow ?? true
      im.receiveShadow = true
      if (isInstanceBatch(im)) {
        const lowerPart = lowerParts[partIndex]
        if (lowerPart?.name === p.name && lowerPart.matrix.equals(p.matrix)) {
          const lowerGeo = instanceGeometry(opts.radialNormals && pm.alphaTest > 0
            ? radialize(lowerPart.geometry, p.matrix, centre, opts.radialNormals)
            : lowerPart.geometry)
          im.addLOD(lowerGeo, mat, quiverLOD ? 25 : mobile?.low ? 32 : 48)
          const lod = im.LODinfo.render.levels[1].object
          lod.name = im.name + ' (distance LOD)'
          lod.receiveShadow = true
          // Use a fixed LOD in sun space so orbiting never invalidates the cached shadow map.
          if (im.castShadow) im.addShadowLOD(im.geometry)
        }
        if (b.list.length >= 12) im.computeBVH()
      } else im.instanceMatrix.needsUpdate = true
      im.computeBoundingSphere()
      group.add(im)
    }
  }
  return mergeBedPlants ? batchByCluster(group, () => key, { decodeAssets: true }) : group
}

const reflectedRockGeometry = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
function mirroredRock(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const cached = reflectedRockGeometry.get(source)
  if (cached) return cached
  // Reflect the scan and reverse its winding once. InstancedMesh requires positive scales.
  const geometry = source.clone().scale(-1, 1, 1)
  const indices = geometry.index ?? new THREE.Uint32BufferAttribute(
    Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i), 1,
  )
  for (let i = 0; i < indices.count; i += 3) {
    const second = indices.getX(i + 1)
    indices.setX(i + 1, indices.getX(i + 2))
    indices.setX(i + 2, second)
  }
  geometry.setIndex(indices)
  reflectedRockGeometry.set(source, geometry)
  return geometry
}

/** colour-graded clone of a model material (e.g. turn warm sandstone into grey granite) */
const gradeCache = new Map<string, THREE.Material>()
function gradedMaterial(src: THREE.MeshStandardMaterial, g: { sat: number; gain: number; tint?: string }): THREE.Material {
  const key = src.uuid + JSON.stringify(g)
  let m = gradeCache.get(key) as THREE.MeshStandardMaterial | undefined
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
    gradeCache.set(key, m)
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
  const c = centre.clone().applyMatrix4(invMat)
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const rad = new THREE.Vector3(v.x - c.x, (v.y - c.y) * 0.35 + 0.4, v.z - c.z).normalize()
    n.fromBufferAttribute(nrm, i).applyMatrix3(inv).normalize()
    n.lerp(rad, k).normalize()
    nrm.setXYZ(i, n.x, n.y, n.z)
  }
  nrm.needsUpdate = true
  return g
}

// ---------------------------------------------------------------------------------------------

interface MobileScatter { renderer: THREE.WebGLRenderer; low: boolean }

export interface VegetationOpts {
  ground: GroundFn
  lawnAt: (x: number, z: number) => number | boolean
  /** areas that must stay clear (house footprint, platforms) */
  clear: V2[][]
  forestScale: number
  /** Alpha-to-coverage requires a multisampled scene buffer. */
  foliageMSAA: boolean
  grassCount: number
  mobile?: MobileScatter
  rng?: number
  /** exterior camera stations: forest trees keep a clear radius around them so no crown fills the frame */
  stations?: V2[]
  exteriorViews?: readonly ViewSpec[]
}

export async function buildVegetation(site: SiteSpec, o: VegetationOpts): Promise<THREE.Group> {
  const group = new THREE.Group()
  group.name = 'vegetation'
  const rnd = mulberry(o.rng ?? 11)
  const coast = makeCoast(site)
  const compact = !!o.mobile?.low
  let scrubParents: Placement[] = []
  const models = new Map<string, { key: string; placements: Placement[]; options: ModelOptions }>()
  const queueModel = (key: string, placements: Placement[], options: ModelOptions) => {
    if (!placements.length) return
    const id = o.mobile ? key + JSON.stringify(options) : String(models.size)
    const entry = models.get(id)
    if (entry) entry.placements.push(...placements)
    else models.set(id, { key, placements, options })
  }

  // --- specimen trees + forest ring
  const bySpecies = new Map<TreeSpec['species'], Placement[]>()
  const add = (sp: TreeSpec['species'], p: Placement) => { const l = bySpecies.get(sp) ?? []; l.push(p); bySpecies.set(sp, l) }
  const lite = o.forestScale < 1
  const nearDetail = lite ? 'mobile' : 'near'
  const hasLo = (sp: string) => sp === 'fir_big' || sp === 'pine_big' || sp === 'tree_small'
  const liteOf = (sp: TreeSpec['species']) => (lite && hasLo(sp) ? (`${sp}_lo` as TreeSpec['species']) : sp)
  for (const t of site.trees ?? []) add(liteOf(t.species), { x: t.x, y: o.ground(t.x, t.z) - 0.05, z: t.z, rot: THREE.MathUtils.degToRad(t.rot ?? rnd() * 360), scale: t.scale ?? 1 })
  if (site.forest) {
    const n = Math.round(site.forest.count * o.forestScale)
    let placed = 0, guard = 0
    while (placed < n && guard++ < n * 20) {
      const a = rnd() * Math.PI * 2
      const r = site.forest.inner + Math.pow(rnd(), 1.5) * (site.forest.outer - site.forest.inner) // denser near the clearing edge
      const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.85 - 4
      // keep the view from the front open: thin the ring in a cone toward +z
      if (z > 10 && Math.abs(x) < z * 0.9 && rnd() < 0.75) continue
      if (o.stations?.some(([sx, sz]) => (x - sx) ** 2 + (z - sz) ** 2 < 17 * 17)) continue
      const sp = site.forest.species[Math.floor(rnd() * site.forest.species.length)]
      const lo = hasLo(sp) || PROC_SPECIES[sp] || isSpecimenTree(sp) ? `${sp}_lo` : sp
      add(lo as TreeSpec['species'], { x, y: o.ground(x, z) - 0.1, z, rot: rnd() * Math.PI * 2, scale: 0.75 + rnd() * 0.55 })
      placed++
    }
  }
  for (const [sp, list] of bySpecies) {
    const far = sp.endsWith('_lo')
    if (CONIFER_SPECIES[sp]) { group.add(instanceConifers(sp, list, !far, rnd)); continue }
    const base = baseSpecies(sp)
    if (isSpecimenTree(base)) {
      // Pine and gum previously used the scatter PRNG for instance tint. Keep
      // their three draws per tree so existing bed and rock placements repeat.
      const tintRng = base === 'stonePine' || base === 'eucalyptus' ? rnd : undefined
      group.add(instanceSpecimenTrees(base, list, far ? 'forest' : lite ? 'mobile' : 'specimen', o.foliageMSAA, tintRng))
      continue
    }
    if (base === 'chaparral' && far && coast) {
      scrubParents = list
      // The authored planting uses the same random sequence across the different scatter tiers.
      for (const _ of list) { rnd(); rnd(); rnd() }
      continue
    }
    if (PROC_SPECIES[base]) {
      group.add(instanceProc(base, list, far ? 'far' : nearDetail, !far, o.foliageMSAA, rnd))
      continue
    }
    queueModel(sp, list, { variants: true, castShadow: !far, radialNormals: sp.startsWith('tree_small') ? 0.5 : 0.62, tree: true })
  }

  // --- planting beds
  for (const bed of site.beds ?? []) {
    const pts = scatterInPoly(bed.poly, bed.density, rnd)
    const plants = new Map<string, Placement[]>()
    for (const [x, z] of pts) {
      // keep foliage out of the walls and off the decks: plants grow at least 45 cm from the house / platforms
      if (o.clear.some((poly) => nearPoly(x, z, poly, 0.45))) continue
      const kind = bed.plants[Math.floor(rnd() * bed.plants.length)]
      const pl: Placement = { x, y: o.ground(x, z), z, rot: rnd() * Math.PI * 2, scale: 0.8 + rnd() * 0.45 }
      const l = plants.get(kind) ?? []; l.push(pl); plants.set(kind, l)
    }
    for (const [kind, list] of plants) {
      if (kind === 'grassPlume') { group.add(makeGrassClumps(list, rnd, o.mobile?.low)); continue }
      const def = PLANTS[kind]
      if (!def) continue
      if (def.proc) {
        const plants = list.map((pl) => ({ ...pl, scale: pl.scale * def.scale, y: pl.y + (def.sink ?? 0) }))
        group.add(instanceProc(def.proc, plants, nearDetail, def.shadow ?? true, o.foliageMSAA, rnd))
        continue
      }
      const keyOf = () => def.keys[Math.floor(rnd() * def.keys.length)]
      // split the list over the variants of the plant palette so beds are not repetitive
      const byKey = new Map<string, Placement[]>()
      for (const pl of list) { const k = keyOf(); const l = byKey.get(k) ?? []; l.push({ ...pl, scale: pl.scale * def.scale, y: pl.y + (def.sink ?? 0) }); byKey.set(k, l) }
      for (const [k, l] of byKey) queueModel(k, l, { variants: def.variants, castShadow: def.shadow ?? true, radialNormals: def.radial })
    }
    // rocks: half-buried boulders, bigger ones toward the bed's centre
    if (bed.rocks) {
      const rocks = scatterInPoly(bed.poly, Math.min(1, bed.rocks / 18), rnd).slice(0, bed.rocks)
      const keys = ['rock_moss_1', 'rock_moss_2', 'stone', 'rock_moss_1', 'rock_moss_2']
      const byKey = new Map<string, Placement[]>()
      rocks.forEach(([x, z], i) => {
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
      if (o.clear.some((poly) => nearPoly(x, z, poly, 0.35))) continue
      list.push({ x, y: o.ground(x, z) - 0.06, z, rot: rnd() * 6.28, scale: 0.35 + rnd() * 0.35 })
    }
    queueModel(rnd() < 0.5 ? 'rock_moss_1' : 'rock_moss_2', list, { castShadow: true, grade: ROCK_GRADE, clearFootprint: true })
  }
  if (coast) {
    const { outcrops, boulders } = hillsideRocks(site, o, coast)
    queueModel('coastal_outcrop', outcrops.filter((_, i) => compact || i % 2 === 0), { castShadow: !compact })
    if (!compact) {
      queueModel('coastal_outcrop', outcrops.filter((_, i) => i % 2 === 1), { castShadow: true, mirror: true })
      queueModel('coastal_boulder', boulders, { castShadow: true })
    }
    const rubble = compact ? outcrops : [...outcrops, ...boulders]
    const scrubRng = mulberry((o.rng ?? 11) + 1281)
    const patches = scrubPatches(site, o, coast, [...scrubParents, ...rubble], scrubRng)
    if (patches.length) group.add(instanceScrub(patches, o.foliageMSAA, compact, scrubRng))
    if (rubble.length) group.add(rockContacts(o.ground, rubble))
  }
  // One plant that fails to load must not stop the rest of the planting.
  if (o.mobile) batchProceduralPlants(group, o.mobile.renderer)
  const settled = await Promise.allSettled([...models.values()].map(({ key, placements, options }) =>
    instanceModel(key, placements, options, o.mobile, o.clear)))
  for (const r of settled) {
    if (r.status === 'fulfilled') group.add(r.value)
    else console.warn('planting: skipped a plant group', r.reason)
  }
  return group
}

/** Coalesce identical seeded variants across beds before building per-instance culling trees. */
function batchProceduralPlants(group: THREE.Group, renderer: THREE.WebGLRenderer): void {
  const variants = new Map<string, THREE.InstancedMesh[]>()
  group.traverse((o) => {
    const mesh = o as THREE.InstancedMesh
    if (!mesh.isInstancedMesh || mesh.userData.ownsBatchGeometry) return
    const mat = mesh.material as THREE.Material
    const key = `${mesh.geometry.id}:${mat.id}:${mesh.castShadow}`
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
    }
    batch.computeBoundingSphere()
    if (count >= 12) batch.computeBVH()
    group.add(batch)
  }
}

function outsideGarden(site: SiteSpec, o: VegetationOpts, x: number, z: number, radius: number) {
  if (Number(o.lawnAt(x, z)) > 0.08 || o.clear.some((p) => nearPoly(x, z, p, radius + 0.8))) return false
  if (site.beds?.some((b) => nearPoly(x, z, b.poly, radius))) return false
  return !site.paths?.some((p) => p.pts.some((b, i) =>
    i > 0 && segmentDistance(x, z, p.pts[i - 1], b) < p.width * 0.5 + radius))
}

function hillsideRocks(site: SiteSpec, o: VegetationOpts, coast: Coast) {
  const outcrops: Placement[] = [], boulders: Placement[] = []
  const rnd = mulberry((o.rng ?? 11) + 3514)
  const sea = oceanLevel(site)
  const eyes = (o.exteriorViews ?? []).flatMap(({ pos, target, fov }) => [1, 1.37].map((pullback) => {
    const aim = new THREE.Vector3(...target)
    const eye = new THREE.PerspectiveCamera(pullback > 1 ? 66 : fov ?? 50, pullback > 1 ? 0.59 : 1.7, 0.05, 300)
    eye.position.set(...pos).sub(aim).multiplyScalar(pullback).add(aim)
    eye.lookAt(aim)
    eye.updateMatrixWorld()
    return eye
  }))
  const projected = new THREE.Vector3()
  const safe = (x: number, y: number, z: number, radius: number) => {
    if (y < sea + 3.5 || !outsideGarden(site, o, x, z, radius)) return false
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
      if (slopeAt(x, z) < 0.23 || !safe(x, o.ground(x, z), z, 3.1)) continue
      if (outcrops.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < 22 ** 2)) continue
      outcrops.push(add(x, z, 0.64 + rnd() * 1.07, 1.1 + rnd() * 0.3))
      for (let j = 0; j < 6; j++) {
        const [bx, bz] = coast.point(u + (rnd() - 0.5) * 11, coast.along(x, z) + 1.6 + rnd() ** 1.5 * 6.3)
        if (!safe(bx, o.ground(bx, bz), bz, 1.7)) continue
        boulders.push(add(bx, bz, 0.18 + rnd() ** 1.7 * 0.69, 0.5 + rnd() * 0.14))
      }
      break
    }
  }
  return { outcrops, boulders }
}

const rockShade = new THREE.MeshBasicMaterial({
  color: '#27241c', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true,
  polygonOffsetFactor: -2, polygonOffsetUnits: -2,
})

function rockContacts(ground: GroundFn, rocks: Placement[]) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const sides = 8
  for (const p of rocks) {
    const start = positions.length / 3
    positions.push(p.x, ground(p.x, p.z) + 0.04, p.z)
    colors.push(1, 1, 1, 0.54)
    for (const radius of [0.72, 1.4]) for (let i = 0; i < sides; i++) {
      const a = -i * Math.PI * 2 / sides
      const x = p.x + Math.cos(a) * radius * p.scale * 1.6
      const z = p.z + Math.sin(a) * radius * p.scale * 1.6
      positions.push(x, ground(x, z) + 0.04, z)
      colors.push(1, 1, 1, radius < 1 ? 0.27 : 0)
    }
    for (let i = 0; i < sides; i++) {
      const a = start + 1 + i, b = start + 1 + (i + 1) % sides
      indices.push(start, a, b, a, a + sides, b, b, a + sides, b + sides)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  const mesh = new THREE.Mesh(geometry, rockShade)
  mesh.name = 'rock contact shade'
  return mesh
}

function scrubPatches(site: SiteSpec, o: VegetationOpts, coast: Coast, parents: Placement[], rnd: () => number): Placement[] {
  const patches: Placement[] = []
  const sea = oceanLevel(site)
  const groups = [...parents]
  const limit = o.mobile?.low ? 149 : 185
  for (let z = -limit; z <= limit; z += 8) for (let x = -limit; x <= limit; x += 8) {
    const dx = x + (rnd() - 0.5) * 7, dz = z + (rnd() - 0.5) * 7
    const r = Math.hypot(dx, dz)
    if (r < 22 || r > limit || rnd() > 0.29 || o.ground(dx, dz) < sea + 4) continue
    groups.push({ x: dx, y: 0, z: dz, rot: 0, scale: 0.64 + rnd() * 0.92 })
  }
  for (const parent of groups) {
    const phase = rnd() * 6.283, stretch = 0.42 + rnd() * 0.44
    const cos = Math.cos(phase), sin = Math.sin(phase)
    const n = 2 + Math.floor(rnd() * 5)
    for (let i = 0; i < n; i++) {
      const angle = i * 2.39996 + (rnd() - 0.5) * 0.86
      const spread = i === 0 ? 0 : 0.8 + rnd() * 5.3
      const u = Math.cos(angle) * spread, v = Math.sin(angle) * spread * stretch
      const x = parent.x + u * cos - v * sin, z = parent.z + u * sin + v * cos
      const across = coast.across(x, z)
      if (Math.abs(across) > 35 && Math.abs(across) < 190 &&
        Math.abs(coast.along(x, z) - coast.street(across)) < 5) continue
      const y = o.ground(x, z)
      if (y < sea + 4.5 || !outsideGarden(site, o, x, z, 1.1)) continue
      if (o.stations?.some(([sx, sz]) => (x - sx) ** 2 + (z - sz) ** 2 < 8 ** 2)) continue
      const scale = Math.max(0.43, parent.scale) * (0.63 + rnd() * 0.68)
      patches.push({ x, y: y - 0.06, z, rot: rnd() * Math.PI * 2, scale })
    }
  }
  return patches
}

/** Each cached coastal variant shares its instance transforms across bark and foliage. */
function instanceProc(sp: string, list: Placement[], detail: CoastalDetail, castShadow: boolean,
  multisample: boolean, rnd: () => number): THREE.Group {
  const variants = procVariants(sp, detail)
  const g = new THREE.Group()
  g.name = `proc:${sp}${detail === 'far' ? '_lo' : ''}`
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3(), c = new THREE.Color(), yAxis = new THREE.Vector3(0, 1, 0)
  variants.forEach((parts, vi) => {
    const mine = list.filter((_, i) => i % variants.length === vi)
    if (!mine.length) return
    const meshes = parts.map(({ geometry, texture }) => new THREE.InstancedMesh(geometry, procMaterial(texture, multisample), mine.length))
    mine.forEach((pl, i) => {
      q.setFromAxisAngle(yAxis, pl.rot)
      s.setScalar(pl.scale)
      t.set(pl.x, pl.y, pl.z)
      m4.compose(t, q, s)
      const k = 0.82 + rnd() * 0.28
      c.setRGB(k * (0.97 + rnd() * 0.06), k, k * (0.95 + rnd() * 0.08))
      for (const mesh of meshes) {
        mesh.setMatrixAt(i, m4)
        mesh.setColorAt(i, c)
      }
    })
    for (const mesh of meshes) {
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
function instanceConifers(sp: string, list: Placement[], castShadow: boolean, rnd: () => number): THREE.Group {
  const def = CONIFER_SPECIES[sp]
  // the far forest ring ('_lo') uses the lighter variant: it is only ever seen at a distance
  const detail = sp.endsWith('_lo') ? 0.8 : 1
  const key = `${def.kind}-${def.height}-${detail}`
  let variants = coniferGeoCache.get(key)
  if (!variants) { variants = [1, 2, 3, 4].map((s) => coniferGeometry(s * 31 + def.height, def.kind, def.height, detail)); coniferGeoCache.set(key, variants) }
  const mats = coniferMaterials(def.kind)
  const g = new THREE.Group()
  g.name = `conifers:${sp}`
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3(), c = new THREE.Color()
  variants.forEach((v, vi) => {
    const mine = list.filter((_, i) => i % variants!.length === vi)
    if (!mine.length) return
    const trunk = new THREE.InstancedMesh(v.trunk, mats.bark, mine.length)
    const crown = new THREE.InstancedMesh(v.foliage, mats.foliage, mine.length)
    mine.forEach((pl, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pl.rot)
      s.setScalar(pl.scale)
      t.set(pl.x, pl.y, pl.z)
      m4.compose(t, q, s)
      trunk.setMatrixAt(i, m4)
      crown.setMatrixAt(i, m4)
      // gentle per-tree hue/value variation: blue-green to yellow-green
      c.setHSL(0.24 + (rnd() - 0.5) * 0.05, 0.25 + rnd() * 0.15, 0.78 + rnd() * 0.22)
      crown.setColorAt(i, c)
    })
    for (const im of [trunk, crown]) { im.castShadow = castShadow; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere() }
    if (crown.instanceColor) crown.instanceColor.needsUpdate = true
    g.add(trunk, crown)
  })
  return g
}

function scatterInPoly(poly: V2[], density: number, rnd: () => number): V2[] {
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity
  for (const [x, z] of poly) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z) }
  const spacing = 0.55 / Math.sqrt(Math.max(0.05, density))
  const out: V2[] = []
  const tries = Math.ceil(((maxx - minx) * (maxz - minz)) / (spacing * spacing)) * 6
  for (let i = 0; i < tries; i++) {
    const x = minx + rnd() * (maxx - minx), z = minz + rnd() * (maxz - minz)
    if (!pointInPoly(x, z, poly)) continue
    if (out.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < spacing * spacing)) continue
    out.push([x, z])
  }
  return out
}

function makeGrassClumps(list: Placement[], rnd: () => number, low?: boolean): THREE.Object3D {
  const geo = makeGrassClump(Math.floor(rnd() * 1000), low ? { blades: 18, plumes: 7 } : {})
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })
  const im = new THREE.InstancedMesh(geo, mat, list.length)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion()
  list.forEach((p, i) => {
    q.setFromEuler(new THREE.Euler(0, p.rot, 0))
    m4.compose(new THREE.Vector3(p.x, p.y - 0.02, p.z), q, new THREE.Vector3(p.scale, p.scale * (0.85 + rnd() * 0.3), p.scale))
    im.setMatrixAt(i, m4)
  })
  im.castShadow = true
  im.receiveShadow = true
  im.name = 'grassPlumes'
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
