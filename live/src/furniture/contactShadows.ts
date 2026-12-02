import * as THREE from 'three'
import { clipHalfPlane, signedArea } from '../builder/geo'
import type { GroundFn } from '../landscape/terrain'
import type { V2 } from '../model/spec'

export interface ContactSurface {
  outline: V2[]
  y: number
  baked?: boolean
}

export interface FloorFurniture {
  id: string
  holder: THREE.Group
  bounds: THREE.Box3
  surfaces: ContactSurface[]
  rug?: boolean
  tabletop?: boolean
  skirt?: boolean
  floor?: number
  rugOutline?: V2[]
  baked?: boolean
  bakedPile?: boolean
}

const CELL_SIZE = 0.035
const CLEARANCE = 0.025
const BIAS = 0.0014

const patchCache = new WeakMap<THREE.BufferGeometry, Map<string, Patch[]>>()

interface SupportMesh { geometry: THREE.BufferGeometry; local: THREE.Matrix4 }

function supportPatches(holder: THREE.Group, inverse: THREE.Matrix4, bottom: number): Patch[] {
  const parts: SupportMesh[] = []
  const box = new THREE.Box3()
  holder.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh)) return
    const { geometry } = object
    const local = new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld)
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    if (!geometry.getAttribute('position') || !geometry.boundingBox || box.copy(geometry.boundingBox).applyMatrix4(local).min.y > bottom) return
    parts.push({ geometry, local })
  })
  const first = parts[0]?.geometry
  if (!first) return []
  // The sampling grid is in holder space. Keep the scale, full relative transforms,
  // cutoff and companion meshes in the key so split supports still share the same cells.
  const key = JSON.stringify([bottom, parts.map(({ geometry, local }) => {
    const position = geometry.getAttribute('position')
    return [geometry.id, position instanceof THREE.InterleavedBufferAttribute ? position.data.version : position.version,
      geometry.index?.version, local.elements]
  })])
  let variants = patchCache.get(first)
  if (!variants) patchCache.set(first, variants = new Map())
  const cached = variants.get(key)
  if (cached) return cached
  const patches = contactClusters(parts, bottom).map(supportPatch)
  if (variants.size === 12) variants.delete(variants.keys().next().value!)
  variants.set(key, patches)
  return patches
}

/** Group the lowest mesh edges so split meshes and scans still find the same feet. */
function contactClusters(parts: SupportMesh[], bottom: number): THREE.Vector2[][] {
  const cells = new Map<string, THREE.Vector2>()
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  const mark = (x: number, z: number) => {
    const u = Math.floor(x / CELL_SIZE), v = Math.floor(z / CELL_SIZE)
    const key = `${u},${v}`
    if (!cells.has(key)) cells.set(key, new THREE.Vector2(u, v))
  }
  for (const { geometry, local } of parts) {
    const vertices = geometry.getAttribute('position')
    const index = geometry.index
    const at = (i: number) => index ? index.getX(i) : i
    const e = local.elements
    // Upright furniture needs only its local Y component. Tilted parts use the
    // full affine Y row to preserve the same cutoff.
    const upright = e[1] === 0 && e[9] === 0
    const inverseW = 1 / e[15]
    const above = (i: number) => (upright ? e[5] * vertices.getY(i) + e[13]
      : e[1] * vertices.getX(i) + e[5] * vertices.getY(i) + e[9] * vertices.getZ(i) + e[13]) * inverseW > bottom
    for (let i = 0, count = index?.count ?? vertices.count; i < count; i += 3) {
      for (let corner = 0; corner < 3; corner++) {
        const from = at(i + corner)
        if (above(from)) continue
        a.fromBufferAttribute(vertices, from).applyMatrix4(local)
        mark(a.x, a.z)
        const to = at(i + (corner + 1) % 3)
        if (above(to)) continue
        b.fromBufferAttribute(vertices, to).applyMatrix4(local)
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL_SIZE * 0.5))
        for (let step = 1; step < steps; step++) {
          mark(THREE.MathUtils.lerp(a.x, b.x, step / steps), THREE.MathUtils.lerp(a.z, b.z, step / steps))
        }
      }
    }
  }
  const clusters: THREE.Vector2[][] = []
  for (const [key, cell] of cells) {
    cells.delete(key)
    const cluster = [cell]
    for (const point of cluster) {
      for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) {
        const key = `${point.x + du},${point.y + dv}`
        const neighbor = cells.get(key)
        if (neighbor) { cluster.push(neighbor); cells.delete(key) }
      }
    }
    clusters.push(cluster.map(({ x, y }) => new THREE.Vector2((x + 0.5) * CELL_SIZE, (y + 0.5) * CELL_SIZE)))
  }
  return clusters
}

interface Patch {
  x: number
  z: number
  width: number
  depth: number
  angle: number
  radius: number
  reach: number
  opacity: number
}

function supportPatch(points: THREE.Vector2[]): Patch {
  const center = points.reduce((sum, point) => sum.add(point), new THREE.Vector2()).divideScalar(points.length)
  let xx = 0, zz = 0, xz = 0
  for (const point of points) {
    const dx = point.x - center.x, dz = point.y - center.y
    xx += dx * dx
    zz += dz * dz
    xz += dx * dz
  }
  // Near-square plinths keep their local axes, even if scan sampling is asymmetric.
  const angle = Math.hypot(xx - zz, 2 * xz) > (xx + zz) * 0.22 ? 0.5 * Math.atan2(2 * xz, xx - zz) : 0
  const c = Math.cos(angle), s = Math.sin(angle)
  const box = new THREE.Box2().setFromPoints(points.map(({ x, y }) => new THREE.Vector2(c * x + s * y, -s * x + c * y)))
  const { x, y } = box.getCenter(center)
  const { x: width, y: depth } = box.getSize(new THREE.Vector2()).addScalar(CELL_SIZE)
  const radius = Math.min(width, depth) * (points.length < 10 ? 0.48 : 0.25)
  const reach = THREE.MathUtils.lerp(0.053, 0.092, THREE.MathUtils.smoothstep(width * depth, 0.01, 0.24))
  return { x: c * x - s * y, z: s * x + c * y, width, depth, angle, radius, reach, opacity: 0.49 }
}

const cross = (a: V2, b: V2, c: V2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const boundsXZ = (points: V2[]) => new THREE.Box2().setFromPoints(points.map(([x, z]) => new THREE.Vector2(x, z)))

function receiver(surface: ContactSurface) {
  const outline = signedArea(surface.outline) < 0 ? surface.outline.slice().reverse() : surface.outline
  const convex = outline.every((point, i) => cross(outline[(i + outline.length - 1) % outline.length],
    point, outline[(i + 1) % outline.length]) >= -1e-8)
  const faces = convex ? [outline] : THREE.ShapeUtils.triangulateShape(outline.map(([x, z]) => new THREE.Vector2(x, z)), [])
    .map((face) => face.map(i => outline[i]))
  return { ...surface, outline, faces, box: boundsXZ(outline) }
}

function clipToReceiver(poly: V2[], face: V2[]): V2[] {
  for (let i = 0; i < face.length; i++) {
    const a = face[i], b = face[(i + 1) % face.length]
    if (poly.every((p) => cross(a, b, p) >= 0)) continue
    poly = clipHalfPlane(poly, a[1] - b[1], b[0] - a[0], b[1] * a[0] - b[0] * a[1])
    if (poly.length < 3) break
  }
  return poly
}

type ContactSample = { item: string; x: number; z: number; y: number; nx: number; nz: number; reach: number }

export type ContactShadowBatch = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>

/** One world-space draw for all contact patches, including the rug-pile receivers. */
export function furnitureContacts(items: FloorFurniture[], ground: GroundFn): ContactShadowBatch | null {
  const position: number[] = [], uv: number[] = [], shape: number[] = [], opacity: number[] = []
  const samples: ContactSample[] = []
  const ranges = new Map<string, [number, number]>()
  const surfaces = new Map<ContactSurface, ReturnType<typeof receiver>>()
  const p = new THREE.Vector3()
  const inWorld = (holder: THREE.Group, x: number, z: number): V2 => {
    p.set(x, 0, z).applyMatrix4(holder.matrixWorld)
    return [p.x, p.z]
  }
  const rugs = items.flatMap((item) => {
    const { holder, bounds, rug, rugOutline, bakedPile } = item
    if (!rug || !holder.visible) return []
    holder.updateWorldMatrix(true, false)
    const { min, max } = bounds
    const outline = (rugOutline ?? [[min.x, min.z], [max.x, min.z], [max.x, max.z], [min.x, max.z]] as V2[])
      .map(([x, z]) => inWorld(holder, x, z))
    const y = holder.getWorldPosition(p).y
    return [{ item, y, surface: receiver({ outline, y: y + max.y, baked: bakedPile }) }]
  })

  for (const item of items) {
    const { id, holder, bounds, floor, tabletop, skirt, baked } = item
    const { min, max } = bounds
    const width = max.x - min.x, depth = max.z - min.z
    if (!holder.visible || Math.min(width, depth) < 0.012) continue
    holder.updateWorldMatrix(true, true)
    const y = holder.getWorldPosition(p).y
    const casterY = y + min.y
    const air = Math.max(0, casterY - (floor ?? y))
    if (air > 0.18) continue
    const inverse = holder.matrixWorld.clone().invert()
    const ownRug = rugs.find((rug) => rug.item === item)
    const receivers = item.surfaces.map((surface) => {
      let cached = surfaces.get(surface)
      if (!cached) { cached = receiver(surface); surfaces.set(surface, cached) }
      return cached
    }).filter((surface) => surface.y > (floor ?? y) - 0.24 && surface.y < casterY + CLEARANCE)
    const onTerrain = floor !== undefined && !receivers.some((surface) =>
      Math.abs(surface.y - floor) < CLEARANCE && surface.faces.some((face) =>
        face.every((a, i) => cross(a, face[(i + 1) % face.length], [holder.position.x, holder.position.z]) >= -1e-7)))
    if (!item.rug && !tabletop) {
      for (const rug of rugs) {
        if (Math.abs(rug.y - (floor ?? y)) < CLEARANCE) receivers.push(rug.surface)
      }
    }

    const project = (quad: V2[], coords: (x: number, z: number) => V2, dims: number[], weight: number, tight: boolean) => {
      const emit = (poly: V2[], elevation: (x: number, z: number) => number, strength: number, coverage: number) => {
        if (poly.length < 3 || signedArea(poly) < 1e-8) return
        let range = ranges.get(id)
        if (!range) { range = [position.length / 3, 0]; ranges.set(id, range) }
        for (let i = 1; i + 1 < poly.length; i++) {
          for (const [x, z] of [poly[0], poly[i + 1], poly[i]]) {
            position.push(x, elevation(x, z) + BIAS, z)
            uv.push(...coords(x, z))
            shape.push(...dims)
            opacity.push(strength, coverage)
          }
        }
        range[1] = position.length / 3
      }
      if (tabletop) {
        emit(quad, () => y, weight, 0)
        return
      }
      const box = boundsXZ(quad)
      for (const surface of receivers) {
        if (!surface.box.intersectsBox(box)) continue
        // Across a step, a gap weakens the soft pool and removes the tight contact.
        const separation = Math.max(0, (floor ?? y) - surface.y)
        const weightAtSurface = weight * (1 - THREE.MathUtils.smoothstep(separation, CLEARANCE, tight ? 0.07 : 0.24))
        if (weightAtSurface <= 0) continue
        const coverage = surface.baked ? baked ? 1 : tight ? 0.24 : 0.48 : 0
        for (const face of surface.faces) emit(clipToReceiver(quad, face), () => surface.y, weightAtSurface, coverage)
      }
      if (onTerrain) {
        const height = (x: number, z: number) => ground(x, z)
        const heights = quad.map(([x, z]) => height(x, z))
        if (heights.every((h) => Math.abs(h - (floor ?? y)) < 0.22)) {
          // Subdivide sloping ground around the centre so the quad follows the grade.
          if (Math.max(...heights) - Math.min(...heights) < 0.012) emit(quad, height, weight, 0)
          else {
            const mid: V2 = [(quad[0][0] + quad[2][0]) * 0.5, (quad[0][1] + quad[2][1]) * 0.5]
            for (let i = 0; i < 4; i++) emit([quad[i], quad[(i + 1) % 4], mid], height, weight * 0.65, 0)
          }
        }
      }
    }

    if (ownRug) {
      const { outline } = ownRug.surface
      const before = (a: V2, b: V2) => new THREE.Vector2(b[1] - a[1], a[0] - b[0]).normalize()
      const reach = 0.025
      const outer = outline.map((a, i) => {
        const incoming = before(outline[(i + outline.length - 1) % outline.length], a)
        const outgoing = before(a, outline[(i + 1) % outline.length])
        const normal = incoming.add(outgoing).normalize()
        const pad = reach / Math.max(0.6, normal.dot(outgoing))
        return [a[0] + pad * normal.x, a[1] + pad * normal.y] as V2
      })
      outline.forEach((a, i) => {
        const j = (i + 1) % outline.length
        const normal = before(a, outline[j])
        project([a, outer[i], outer[j], outline[j]], (x, z) =>
          [(normal.x * (x - a[0]) + normal.y * (z - a[1])) / reach, 0], [0, 0, -1, reach], 0.18, true)
      })
      continue
    }

    const patch = (patch: Patch, tight = false) => {
      const { x, z, width, depth, angle, radius, reach, opacity } = patch
      const c = Math.cos(angle), s = Math.sin(angle)
      // Reserve a small margin for the golden-hour penumbra.
      const hw = width * 0.5 + reach * 1.28, hd = depth * 0.5 + reach * 1.28
      const corners: V2[] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]
      const quad = corners.map(([u, v]) => inWorld(holder, x + c * u - s * v, z + s * u + c * v))
      const coords = (px: number, pz: number): V2 => {
        p.set(px, y, pz).applyMatrix4(inverse)
        const dx = p.x - x, dz = p.z - z
        return [dx * c + dz * s, -dx * s + dz * c]
      }
      project(quad, coords, [width * 0.5 - radius, depth * 0.5 - radius, radius, reach],
        opacity * (1 - THREE.MathUtils.smoothstep(air, 0.012, 0.18)), tight)
      if (!tight && !skirt) return
      const edges: [number, number, number, number][] = [
        [-width / 2, 0, -1, 0], [width / 2, 0, 1, 0], [0, -depth / 2, 0, -1], [0, depth / 2, 0, 1],
      ]
      for (const [u, v, nu, nv] of edges) {
        const point = inWorld(holder, x + c * u - s * v, z + s * u + c * v)
        const tip = inWorld(holder, x + c * nu - s * nv, z + s * nu + c * nv)
        const center = inWorld(holder, x, z)
        samples.push({ item: holder.userData.item, x: point[0], z: point[1], y: floor ?? y,
          nx: tip[0] - center[0], nz: tip[1] - center[1], reach })
      }
    }

    if (tabletop) {
      patch({ x: 0, z: 0, width, depth, angle: 0, radius: Math.min(width, depth) * 0.46, reach: 0.028, opacity: 0.46 })
      continue
    }
    const supports = supportPatches(holder, inverse, min.y + 0.018)
    const substantial = supports.some((support) => support.width * support.depth > 0.18)
    const pool = !substantial && !skirt && supports.length > 0
      ? new THREE.Box2().setFromPoints(supports.flatMap((s) => {
        const span = (s.width + s.depth) * 0.25
        return [new THREE.Vector2(s.x - span, s.z - span), new THREE.Vector2(s.x + span, s.z + span)]
      }))
      : new THREE.Box2(new THREE.Vector2(min.x, min.z), new THREE.Vector2(max.x, max.z))
    const poolSize = pool.getSize(new THREE.Vector2())
    const center = pool.getCenter(new THREE.Vector2())
    const reach = THREE.MathUtils.clamp(0.072 + 0.066 * (max.y - min.y) + 0.037 * Math.min(width, depth), 0.09, 0.21)
    patch({ x: center.x, z: center.y, width: poolSize.x, depth: poolSize.y, angle: 0,
      radius: Math.min(poolSize.x, poolSize.y) * (substantial || skirt ? 0.18 : 0.38),
      reach, opacity: substantial || skirt ? 0.30 : 0.23 })
    for (const support of supports) patch(support, true)
  }

  if (!position.length) return null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('shape', new THREE.Float32BufferAttribute(shape, 4))
  geometry.setAttribute('opacity', new THREE.Float32BufferAttribute(opacity, 2))
  const material = new THREE.ShaderMaterial({
    uniforms: {
      daylight: new THREE.Uniform(1), golden: new THREE.Uniform(0), bakedWeight: new THREE.Uniform(0),
      hiddenRange: new THREE.Uniform(new THREE.Vector2()),
    },
    vertexShader: `
      uniform vec2 hiddenRange;
      attribute vec4 shape;
      attribute vec2 opacity;
      varying vec2 offset;
      varying vec4 profile;
      varying vec2 strength;
      void main() {
        offset = uv;
        profile = shape;
        strength = opacity;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        float vertex = float(gl_VertexID);
        if (vertex >= hiddenRange.x && vertex < hiddenRange.y) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform float daylight;
      uniform float golden;
      uniform float bakedWeight;
      varying vec2 offset;
      varying vec4 profile;
      varying vec2 strength;
      void main() {
        vec2 corner = abs(offset) - profile.xy;
        float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - profile.z;
        float distance = profile.z < 0.0 ? offset.x : edge / profile.w;
        float opacity = (1.0 - smoothstep(-0.14, 1.0 + 0.28 * golden, distance))
          * strength.x * daylight * (1.0 - 0.18 * golden) * (1.0 - strength.y * bakedWeight);
        vec3 absorption = mix(vec3(1.0), vec3(0.79, 0.93, 1.0), golden);
        gl_FragColor = vec4(1.0 - opacity * absorption, 1.0);
      }
    `,
    // Multiplying the lit receiver preserves its texture and avoids N8AO's transparency buffers.
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    toneMapped: false,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'furniture contacts'
  mesh.renderOrder = 3
  mesh.userData.rasterOnly = true
  mesh.userData.contactSamples = samples
  mesh.userData.contactRanges = ranges
  return mesh
}
