import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { capTextileAlbedo } from '../engine/materials'

// ---------------------------------------------------------------------------------------------
// Furniture kit: the contract every procedural furniture generator follows.
//
//  * A generator is `(p: Params, m: FurnMats) => THREE.Group`.
//  * Units are metres. The group's origin is the centre of the item's footprint ON THE FLOOR (y = 0).
//  * The item FACES +Z (the side a person uses / sits on / looks at is toward +z). Back is -z.
//  * Use ONLY materials from `m` (shared, palette-aware). Never create new materials except via
//    `tinted(m.x, '#hex')` for small accents.
//  * Every geometry must have UVs in metres (call `metreUV(geo)` after building primitives, or use
//    the helpers below which already do). This keeps wood/fabric texture scale realistic.
//  * Merge parts that share a material with `mergeByMaterial(parts)` to keep draw calls low.
//  * All meshes cast and receive shadows (handled by `finish(group)`).
// ---------------------------------------------------------------------------------------------

export interface FurnMats {
  fabric: THREE.Material // main upholstery (palette)
  sofaFabric?: THREE.Material // brushed weave for modern upholstery
  fabricAccent: THREE.Material // pillows, throws (palette accent)
  linen: THREE.Material // bedding white/off-white
  mattress: THREE.Material
  leather: THREE.Material
  wood: THREE.Material // light wood (oak), palette-independent
  woodDark: THREE.Material // walnut
  cabinet: THREE.Material // kitchen/bath cabinetry (palette)
  counter: THREE.Material // countertops (palette)
  tile: THREE.Material // backsplash / bath tile (palette)
  brass: THREE.Material // fixtures metal (palette)
  chrome: THREE.Material
  blackMetal: THREE.Material
  porcelain: THREE.Material // sinks, toilets, tubs
  glass: THREE.Material // clear glass (shower screens etc.)
  mirror: THREE.Material
  ceramic: THREE.Material // pots, vases
  rug: THREE.Material
  rattan?: THREE.Material
  cane?: THREE.Material
  paper?: THREE.Material
  plaster?: THREE.Material
  glow: THREE.Material // emissive warm light (bulbs, lamp diffusers)
  lampShade: THREE.Material // fabric shade (slightly emissive at night)
  leaf: THREE.Material // generic plant leaf
  soil: THREE.Material
  stainless: THREE.Material // appliances
}

export type Params = Record<string, number | string | boolean | undefined>
export type Generator = (p: Params, m: FurnMats) => THREE.Group

type Detail = 'low' | 'medium' | 'high'
let detail: Detail = 'high'
export const furnitureDetail = (): Detail => detail

/** Procedural generators are synchronous. Scope tessellation to one generator invocation. */
export function generateFurniture(generator: Generator, p: Params, m: FurnMats, tier: Detail): THREE.Group {
  const previous = detail
  detail = tier
  try { return generator(p, m) } finally { detail = previous }
}

export function num(p: Params, k: string, d: number): number { const v = p[k]; return typeof v === 'number' ? v : d }
export function str(p: Params, k: string, d: string): string { const v = p[k]; return typeof v === 'string' ? v : d }
export function bool(p: Params, k: string, d: boolean): boolean { const v = p[k]; return typeof v === 'boolean' ? v : d }

/** Box-project UVs in metres (dominant-axis projection), works for any geometry. */
export function metreUV(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (!g.hasAttribute('normal')) g.computeVertexNormals()
  const pos = g.getAttribute('position')
  const uv = new Float32Array(pos.count * 2)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (let face = 0; face < pos.count; face += 3) {
    a.fromBufferAttribute(pos, face)
    b.fromBufferAttribute(pos, face + 1).sub(a)
    c.fromBufferAttribute(pos, face + 2).sub(a).cross(b)
    const nx = Math.abs(c.x), ny = Math.abs(c.y), nz = Math.abs(c.z)
    for (let i = face; i < face + 3; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      if (ny >= nx && ny >= nz) { uv[i * 2] = x; uv[i * 2 + 1] = z }
      else if (nx >= nz) { uv[i * 2] = z; uv[i * 2 + 1] = y }
      else { uv[i * 2] = x; uv[i * 2 + 1] = y }
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

export interface Part { geo: THREE.BufferGeometry; mat: THREE.Material }

/** rounded box positioned by its centre; r = edge radius */
export function rbox(w: number, h: number, d: number, r: number, x: number, y: number, z: number, mat: THREE.Material, rotY = 0): Part {
  const rr = Math.max(0.0005, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4))
  const g = new RoundedBoxGeometry(w, h, d, rr > 0.004 ? { low: 1, medium: 2, high: 3 }[detail] : 1, rr)
  if (rotY) g.rotateY(rotY)
  g.translate(x, y, z)
  return { geo: metreUV(g), mat }
}

/** plain box by centre */
export function box(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, rotY = 0): Part {
  const g = new THREE.BoxGeometry(w, h, d)
  if (rotY) g.rotateY(rotY)
  g.translate(x, y, z)
  return { geo: metreUV(g), mat }
}

/** cylinder between two points */
export function cyl(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material, seg = 16): Part {
  const dir = new THREE.Vector3().subVectors(b, a)
  const len = dir.length()
  const g = new THREE.CylinderGeometry(r1, r0, len, seg)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()))
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return { geo: metreUV(g), mat }
}

/** lathe (vases, lamp bases, basins): profile points (radius, height) */
export function lathe(profile: [number, number][], x: number, y: number, z: number, mat: THREE.Material, seg = 32): Part {
  const segments = detail === 'low' ? Math.max(12, Math.ceil(seg * 0.65)) : seg
  const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), segments)
  g.translate(x, y, z)
  return { geo: metreUV(g), mat }
}

/** tube along a curve (faucet spouts, handles, cables) */
export function tube(points: THREE.Vector3[], r: number, mat: THREE.Material, seg = 32): Part {
  const curve = new THREE.CatmullRomCurve3(points)
  const segments = detail === 'low' ? Math.max(6, Math.ceil(seg * 0.6)) : seg
  const g = new THREE.TubeGeometry(curve, segments, r, detail === 'low' ? 7 : 10, false)
  return { geo: metreUV(g), mat }
}

interface CushionTailoring { sag: number; bulge: number; welt: number; seed: number; channels?: number }

/** soft cushion: rounded box with a slight crown on top (pillows, seat cushions, mattresses) */
export function cushion(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, crown = 0.25, rotY = 0, tailoring?: CushionTailoring): Part {
  const r = Math.min(h * 0.45, 0.06)
  const g = new RoundedBoxGeometry(w, h, d, { low: 2, medium: 3, high: 4 }[detail], r)
  const pos = g.getAttribute('position')
  const normal = g.getAttribute('normal')
  const n = new THREE.Vector3()
  const hw = w / 2, hd = d / 2
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i)
    const fx = Math.max(0, 1 - (px / hw) ** 2)
    const fz = Math.max(0, 1 - (pz / hd) ** 2)
    const stretch = 1 + 2 * crown * fx * fz
    if (tailoring) {
      const { sag, bulge, seed, channels = 0 } = tailoring
      const load = sag * (1 + 0.2 * Math.sin(seed))
      const boxing = Math.exp(-36 * (py / h) ** 2)
      const seam = 0.003 * boxing
      const front = Math.max(0, pz / hd) ** 4
      const tuft = channels ? 0.008 * Math.exp(-26 * Math.sin(px / w * channels * Math.PI) ** 2) : 0
      pos.setXYZ(i, px - px / hw * seam, py * stretch - (py > 0 ? load * fx * fz : 0),
        pz - pz / hd * seam + front * (bulge * fx * (1 - 4 * (py / h) ** 2) - tuft))
    } else pos.setY(i, py * stretch)
    // Inverse transpose of the local deformation keeps the rounded edges smoothly lit.
    const ny = normal.getY(i) / stretch
    n.set(normal.getX(i) + ny * 4 * crown * py * px * fz / (hw * hw),
      ny, normal.getZ(i) + ny * 4 * crown * py * pz * fx / (hd * hd)).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  if (tailoring?.welt) {
    const path = new THREE.Path()
    const a = hw - 0.004, b = hd - 0.004, c = Math.min(0.031, b * 0.6)
    path.moveTo(-a + c, -b).lineTo(a - c, -b).quadraticCurveTo(a, -b, a, -b + c)
      .lineTo(a, b - c).quadraticCurveTo(a, b, a - c, b).lineTo(-a + c, b)
      .quadraticCurveTo(-a, b, -a, b - c).lineTo(-a, -b + c).quadraticCurveTo(-a, -b, -a + c, -b)
    const meshes = [metreUV(g)]
    for (const seam of [-1, 1]) {
      meshes.push(tube(path.getPoints(2).map(({ x, y }) => new THREE.Vector3(x, seam * h * 0.26, y)),
        tailoring.welt, mat, 24).geo)
    }
    const merged = mergeGeometries(meshes)!
    meshes.forEach((mesh) => mesh.dispose())
    if (rotY) merged.rotateY(rotY)
    return { geo: merged.translate(x, y, z), mat }
  }
  if (rotY) g.rotateY(rotY)
  g.translate(x, y, z)
  return { geo: metreUV(g), mat }
}

/** merge parts per material into one mesh each */
export function mergeByMaterial(parts: Part[], name = 'item'): THREE.Group {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>()
  for (const p of parts) {
    let g = p.geo
    if (g.index) g = g.toNonIndexed()
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k)
    const l = byMat.get(p.mat) ?? []
    l.push(g)
    byMat.set(p.mat, l)
  }
  const group = new THREE.Group()
  group.name = name
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false)
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return group
}

/** clone a material with a different colour (cached per material+colour) */
const tintCache = new WeakMap<THREE.Material, Map<string, THREE.Material>>()
const textiles = new Set(['fabric', 'sofaFabric', 'fabricAccent', 'linen', 'mattress', 'rug'])
export function tinted(mat: THREE.Material, color: string): THREE.Material {
  let colors = tintCache.get(mat)
  if (!colors) tintCache.set(mat, colors = new Map())
  let m = colors.get(color)
  if (!m) {
    m = mat.clone()
    if (m instanceof THREE.MeshStandardMaterial) {
      m.color.set(color)
      if (textiles.has(mat.name)) capTextileAlbedo(m.color)
    } else {
      const tint = (m as THREE.MeshBasicMaterial).color
      tint?.set(color)
    }
    colors.set(color, m)
  }
  return m
}
