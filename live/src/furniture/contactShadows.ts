import * as THREE from 'three'
import { clipHalfPlane } from '../builder/geo'
import type { V2 } from '../model/spec'
import { RUG_HEIGHT } from './procedural/living'

export interface FloorFurniture {
  holder: THREE.Group
  bounds: THREE.Box3
  rug: boolean
  tabletop?: boolean
  skirt?: boolean
  rugOutline?: THREE.Vector2[]
}

const CELL_SIZE = 0.035

/** Join the low edges of each foot before fitting its contact patch. */
function contactClusters(holder: THREE.Group, inverse: THREE.Matrix4, bottom: number, exact = false): THREE.Vector2[][] {
  const cells = new Map<string, THREE.Vector2>()
  const verticesByCell = new Map<THREE.Vector2, THREE.Vector2[]>()
  const cellSize = exact ? 0.025 : CELL_SIZE
  const local = new THREE.Matrix4()
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  const mark = (x: number, z: number, vertex = false) => {
    const u = Math.floor(x / cellSize), v = Math.floor(z / cellSize)
    const key = `${u},${v}`
    let cell = cells.get(key)
    if (!cell) cells.set(key, cell = new THREE.Vector2(u, v))
    if (exact && vertex) {
      let points = verticesByCell.get(cell)
      if (!points) verticesByCell.set(cell, points = [])
      points.push(new THREE.Vector2(x, z))
    }
  }
  holder.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    const geometry = object.geometry
    local.multiplyMatrices(inverse, object.matrixWorld)
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    if (!geometry.boundingBox || geometry.boundingBox.clone().applyMatrix4(local).min.y > bottom) return
    const vertices = geometry.getAttribute('position')
    const index = geometry.index
    const at = (i: number) => index ? index.getX(i) : i
    for (let i = 0, count = index?.count ?? vertices.count; i < count; i += 3) {
      for (let corner = 0; corner < 3; corner++) {
        a.fromBufferAttribute(vertices, at(i + corner)).applyMatrix4(local)
        if (a.y > bottom) continue
        mark(a.x, a.z, true)
        b.fromBufferAttribute(vertices, at(i + (corner + 1) % 3)).applyMatrix4(local)
        if (b.y > bottom) continue
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (cellSize / 2))
        for (let step = 1; step < steps; step++) {
          mark(THREE.MathUtils.lerp(a.x, b.x, step / steps), THREE.MathUtils.lerp(a.z, b.z, step / steps))
        }
      }
    }
  })
  const clusters: THREE.Vector2[][] = []
  for (const [key, cell] of cells) {
    cells.delete(key)
    const cluster = [cell]
    for (const point of cluster) {
      for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) {
        const neighbor = `${point.x + du},${point.y + dv}`
        const sample = cells.get(neighbor)
        if (sample) { cluster.push(sample); cells.delete(neighbor) }
      }
    }
    clusters.push(exact ? cluster.flatMap((point) => verticesByCell.get(point) ?? []) : cluster)
  }
  return clusters
}

/** A single batch covers recessed bases, individual feet and the rug pile. */
export function furnitureContacts(items: FloorFurniture[], withAo: boolean, daylightStrength = 1, listing = false): THREE.Mesh | null {
  if (listing) return listingContacts(items)
  const positions: number[] = [], uvs: number[] = [], strengths: number[] = [], capsules: number[] = [], footprints: number[] = []
  const meshes = items.filter(({ rug }) => !rug)
  const rugs = items.filter(({ rug }) => rug)
  // A broader penumbra is visible beyond the base of solid sofas and cabinets
  // in rooms lit by a window, where the opaque footprint hides the contact center.
  const daylightPenumbra = daylightStrength > 1
  const footprintPadding = daylightPenumbra ? 0.23 : 0.14
  const footprintStrength = daylightPenumbra ? 0.39 : 0.28
  const worldToRug = new THREE.Matrix4()
  const p = new THREE.Vector3()

  for (const { holder, bounds, tabletop } of meshes) {
    const { min, max } = bounds
    const width = max.x - min.x, depth = max.z - min.z
    if (width < 0.015 || depth < 0.015 || min.y > 0.18) continue
    holder.updateMatrixWorld(true)
    const floorY = holder.getWorldPosition(p).y
    const inverse = holder.matrixWorld.clone().invert()

    const patch = (x: number, z: number, hw: number, hd: number, strength: number, angle = 0, segment = 0, footprint = false): void => {
      const c = Math.cos(angle), s = Math.sin(angle)
      const corners: V2[] = [[-hw, -hd], [-hw, hd], [hw, hd], [hw, -hd]]
      const polygon = corners.map(([px, pz]): V2 => {
        p.set(x + px * c - pz * s, 0, z + px * s + pz * c).applyMatrix4(holder.matrixWorld)
        return [p.x, p.z]
      })
      const append = (poly: V2[], y: number): void => {
        for (let i = 1; i + 1 < poly.length; i++) {
          for (const [px, pz] of [poly[0], poly[i], poly[i + 1]]) {
            positions.push(px, y, pz)
            p.set(px, y, pz).applyMatrix4(inverse)
            const dx = p.x - x, dz = p.z - z
            uvs.push((dx * c + dz * s) / hw, (-dx * s + dz * c) / hd)
            strengths.push(strength)
            capsules.push(segment / hw)
            footprints.push(Number(footprint))
          }
        }
      }
      append(polygon, floorY + 0.0015)
      if (tabletop) return
      // Project the same contact onto any rug under it, clipped to the top of the pile.
      for (const rug of rugs) {
        if (Math.abs(rug.holder.position.y - floorY) > 0.008 ||
          rug.holder.position.distanceToSquared(holder.position) > (width + depth + rug.bounds.getSize(p).length()) ** 2) continue
        rug.holder.updateMatrixWorld(true)
        worldToRug.copy(rug.holder.matrixWorld).invert()
        let clipped = polygon.map(([px, pz]): V2 => {
          p.set(px, floorY, pz).applyMatrix4(worldToRug)
          return [p.x, p.z]
        })
        const edge = 0.004
        clipped = clipHalfPlane(clipped, 1, 0, -rug.bounds.min.x - edge)
        clipped = clipHalfPlane(clipped, -1, 0, rug.bounds.max.x - edge)
        clipped = clipHalfPlane(clipped, 0, 1, -rug.bounds.min.z - edge)
        clipped = clipHalfPlane(clipped, 0, -1, rug.bounds.max.z - edge)
        const onRug = clipped.map(([px, pz]): V2 => {
          p.set(px, 0, pz).applyMatrix4(rug.holder.matrixWorld)
          return [p.x, p.z]
        })
        append(onRug, floorY + RUG_HEIGHT + 0.001)
      }
    }

    if (tabletop) {
      patch(0, 0, width / 2 + 0.014, depth / 2 + 0.014, 0.48)
      continue
    }

    patch((min.x + max.x) / 2, (min.z + max.z) / 2, width * 0.5 + footprintPadding, depth * 0.5 + footprintPadding, footprintStrength)
    if (Math.min(width, depth) < 0.13) continue
    for (const cluster of contactClusters(holder, inverse, min.y + 0.025)) {
      const center = cluster.reduce((sum, point) => sum.add(point), new THREE.Vector2()).divideScalar(cluster.length)
      let xx = 0, zz = 0, xz = 0
      for (const point of cluster) {
        const dx = point.x - center.x, dz = point.y - center.y
        xx += dx * dx; zz += dz * dz; xz += dx * dz
      }
      const angle = 0.5 * Math.atan2(2 * xz, xx - zz)
      const c = Math.cos(angle), s = Math.sin(angle)
      let along = 0, across = 0
      for (const point of cluster) {
        const dx = point.x - center.x, dz = point.y - center.y
        along = Math.max(along, Math.abs(dx * c + dz * s))
        across = Math.max(across, Math.abs(-dx * s + dz * c))
      }
      if (across * CELL_SIZE > 0.18) continue // The footprint already covers broad, solid bases.
      const elongated = along > 2 * (across + 0.5)
      const radius = Math.max(0.044, 1.5 * ((elongated ? across : Math.max(along, across)) + 0.5) * CELL_SIZE)
      const segment = elongated ? Math.max(0, (along - across) * CELL_SIZE) : 0
      patch((center.x + 0.5) * CELL_SIZE, (center.y + 0.5) * CELL_SIZE, radius + segment, radius, 0.36, angle, segment)
    }
  }

  if (!positions.length) return null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('strength', new THREE.Float32BufferAttribute(strengths, 1))
  geometry.setAttribute('capsule', new THREE.Float32BufferAttribute(capsules, 1))
  geometry.setAttribute('footprint', new THREE.Float32BufferAttribute(footprints, 1))
  const material = new THREE.ShaderMaterial({
    uniforms: { daylight: new THREE.Uniform(0), daylightStrength: new THREE.Uniform(daylightStrength) },
    vertexShader: `
      attribute float strength;
      attribute float capsule;
      attribute float footprint;
      varying vec2 shadowUv;
      varying float shadowStrength;
      varying float shadowCapsule;
      varying float shadowFootprint;
      void main() {
        shadowUv = uv;
        shadowStrength = strength;
        shadowCapsule = capsule;
        shadowFootprint = footprint;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float daylight;
      uniform float daylightStrength;
      varying vec2 shadowUv;
      varying float shadowStrength;
      varying float shadowCapsule;
      varying float shadowFootprint;
      void main() {
        vec2 shape = abs(shadowUv);
        shape.x = max(0.0, shape.x - shadowCapsule) / (1.0 - shadowCapsule);
        float radius = length(shape);
        if (shadowFootprint > 0.5) {
          vec2 corner = shape - vec2(0.74);
          radius = (length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) + 0.74);
        }
        float contact = min(0.9, shadowStrength * mix(1.0, 1.13 * daylightStrength, daylight));
        gl_FragColor = vec4(0.0, 0.0, 0.0, contact * (1.0 - smoothstep(0.2, 1.0, radius)));
      }
    `,
    // Blend after opaque geometry without triggering n8ao's extra transparency passes.
    transparent: !withAo,
    blending: withAo ? THREE.CustomBlending : THREE.NormalBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    toneMapped: false,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'furniture contacts'
  mesh.renderOrder = 3
  mesh.userData.rasterOnly = true
  return mesh
}

function cross(a: THREE.Vector2, b: THREE.Vector2, p: THREE.Vector2): number {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
}

function supportHull(points: THREE.Vector2[]): THREE.Vector2[] {
  if (points.length < 3) return []
  const sorted = points.slice().sort((a, b) => a.x - b.x || a.y - b.y)
  const half = (ordered: THREE.Vector2[]) => {
    const edge: THREE.Vector2[] = []
    for (const point of ordered) {
      while (edge.length >= 2 && cross(edge[edge.length - 2], edge[edge.length - 1], point) <= 1e-8) edge.pop()
      edge.push(point)
    }
    return edge.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

function outward(a: THREE.Vector2, b: THREE.Vector2): THREE.Vector2 {
  return new THREE.Vector2(b.y - a.y, a.x - b.x).normalize()
}

type ContactVertex = { point: THREE.Vector2; falloff: number }
type ContactSample = { item: string; x: number; z: number; y: number; nx: number; nz: number; reach: number }

function clipContact(facet: ContactVertex[], receiver: THREE.Vector2[]): ContactVertex[] {
  let result = facet
  for (const [i, a] of receiver.entries()) {
    const b = receiver[(i + 1) % receiver.length]
    const clipped: ContactVertex[] = []
    for (const [j, v] of result.entries()) {
      const next = result[(j + 1) % result.length]
      const d = cross(a, b, v.point)
      const e = cross(a, b, next.point)
      if (d >= 0) clipped.push(v)
      if ((d < 0) !== (e < 0)) {
        const t = d / (d - e)
        clipped.push({ point: v.point.clone().lerp(next.point, t), falloff: THREE.MathUtils.lerp(v.falloff, next.falloff, t) })
      }
    }
    if (clipped.length < 3) return []
    result = clipped
  }
  return result
}

function listingContacts(items: FloorFurniture[]): THREE.Mesh | null {
  const position: number[] = [], profile: number[] = []
  const samples: ContactSample[] = []
  const p = new THREE.Vector3()
  const outlineInWorld = (holder: THREE.Group, outline: THREE.Vector2[]) => outline.map(({ x, y }) => {
    p.set(x, 0, y).applyMatrix4(holder.matrixWorld)
    return new THREE.Vector2(p.x, p.z)
  })
  const rugs = items.flatMap(({ holder, rugOutline }) => {
    if (!rugOutline?.length) return []
    holder.updateMatrixWorld(true)
    const contour = outlineInWorld(holder, rugOutline)
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse()
    const bounds = new THREE.Box2().setFromPoints(contour)
    const convex = contour.every((point, i) =>
      cross(contour[(i + contour.length - 1) % contour.length], point, contour[(i + 1) % contour.length]) >= 0)
    const faces = convex ? [contour] : THREE.ShapeUtils.triangulateShape(contour, []).map((face) => face.map(i => contour[i]))
    return [{ holder, y: holder.getWorldPosition(p).y, contour, faces, bounds }]
  })

  const append = (facet: ContactVertex[], y: number, strength: number, core: number) => {
    // XZ contours are counterclockwise in 2D. Reverse the triangles to face up in 3D.
    for (let i = 1; i + 1 < facet.length; i++) {
      for (const { point, falloff } of [facet[0], facet[i + 1], facet[i]]) {
        position.push(point.x, y, point.y)
        profile.push(falloff, strength, core)
      }
    }
  }

  for (const { holder, bounds, rug, tabletop, skirt } of items) {
    const { min, max } = bounds
    if (Math.min(max.x - min.x, max.z - min.z) < 0.015 || min.y > 0.18) continue
    holder.updateMatrixWorld(true)
    const y = holder.getWorldPosition(p).y
    const floorY = y + 0.0015
    const inverse = holder.matrixWorld.clone().invert()
    const receivers = rug || tabletop ? [] : rugs.filter((receiver) => Math.abs(receiver.y - y) < 0.008)

    const shadow = (contour: THREE.Vector2[], reach: number, strength: number, kind: 'support' | 'pool' | 'edge') => {
      if (contour.length < 3) return
      const outer = contour.map((point, i) => {
        const before = outward(contour[(i + contour.length - 1) % contour.length], point)
        const after = outward(point, contour[(i + 1) % contour.length])
        const bisector = before.clone().add(after).normalize()
        return point.clone().addScaledVector(bisector, reach / Math.max(0.5, bisector.dot(after)))
      })
      const box = new THREE.Box2().setFromPoints(outer)
      const nearby = receivers.filter((receiver) => receiver.bounds.intersectsBox(box))
      const core = kind === 'pool' ? 0 : 0.68
      const emit = (facet: ContactVertex[]) => {
        append(facet, floorY, strength, core)
        for (const receiver of nearby) {
          for (const face of receiver.faces) {
            const clipped = clipContact(facet, face)
            append(clipped, receiver.y + RUG_HEIGHT + 0.002, strength, core)
          }
        }
      }
      const innerVertices = contour.map((point) => ({ point, falloff: 0 }))
      const outerVertices = outer.map((point) => ({ point, falloff: 1 }))
      if (kind !== 'edge') emit(innerVertices)
      for (const [i, a] of contour.entries()) {
        const j = (i + 1) % contour.length
        emit([innerVertices[i], outerVertices[i], outerVertices[j], innerVertices[j]])
        if (kind === 'support') {
          const b = contour[j]
          const normal = outward(a, b)
          const count = Math.max(1, Math.ceil(a.distanceTo(b) / 0.20))
          for (let s = 0; s < count; s++) {
            const point = a.clone().lerp(b, (s + 0.5) / count)
            samples.push({ item: holder.userData.item, x: point.x, z: point.y, y, nx: normal.x, nz: normal.y, reach })
          }
        }
      }
    }

    if (rug) {
      const receiver = rugs.find((candidate) => candidate.holder === holder)
      if (receiver) shadow(receiver.contour, 0.018, 0.105, 'edge')
      continue
    }
    if (tabletop) {
      const corners = [new THREE.Vector2(min.x, min.z), new THREE.Vector2(max.x, min.z),
        new THREE.Vector2(max.x, max.z), new THREE.Vector2(min.x, max.z)]
      shadow(outlineInWorld(holder, corners), 0.018, 0.29, 'pool')
      continue
    }

    const supports = contactClusters(holder, inverse, min.y + 0.014, true)
      .map(supportHull).filter((hull) => hull.length >= 3)
    const size = (hull: THREE.Vector2[]) => Math.sqrt(Math.abs(THREE.ShapeUtils.area(hull)))
    const hasPlinth = supports.some((hull) => size(hull) >= 0.18)
    if (skirt && !hasPlinth) {
      // Low upholstered skirts and bed frames sit above their feet. Project
      // their own lower edges, keeping a shallower occlusion than a solid base.
      const lower = supportHull(contactClusters(holder, inverse, min.y + 0.085, true).flat())
      if (size(lower) >= 0.18) shadow(outlineInWorld(holder, lower), 0.14, 0.35, 'support')
    } else if (!hasPlinth && supports.length > 1) {
      const pool = supportHull(supports.flat())
      shadow(outlineInWorld(holder, pool), 0.16, 0.145, 'pool')
    }
    for (const support of supports) {
      const scale = size(support)
      const close = 1 - THREE.MathUtils.smoothstep(min.y, 0.012, 0.16)
      const weight = THREE.MathUtils.smoothstep(scale, 0.012, 0.22)
      shadow(outlineInWorld(holder, support), THREE.MathUtils.lerp(0.042, 0.13, weight),
        THREE.MathUtils.lerp(0.235, 0.48, weight) * close, 'support')
    }
  }

  if (!position.length) return null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('profile', new THREE.Float32BufferAttribute(profile, 3))
  const material = new THREE.ShaderMaterial({
    uniforms: { daylight: new THREE.Uniform(0) },
    vertexShader: `
      attribute vec3 profile;
      varying vec3 contactProfile;
      void main() {
        contactProfile = profile;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 contactProfile;
      void main() {
        float t = contactProfile.x;
        float core = 1.0 - smoothstep(0.0, 0.44, t);
        float pool = 1.0 - smoothstep(0.0, 1.0, t);
        gl_FragColor = vec4(0.0, 0.0, 0.0, contactProfile.y * mix(pool, core, contactProfile.z));
      }
    `,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    toneMapped: false,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'furniture contacts'
  mesh.renderOrder = 3
  mesh.userData.rasterOnly = true
  mesh.userData.contactSamples = samples
  return mesh
}
