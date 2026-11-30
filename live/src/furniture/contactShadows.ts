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
}

const CELL_SIZE = 0.035

/** Join the low edges of each foot before fitting its contact patch. */
function contactClusters(holder: THREE.Group, inverse: THREE.Matrix4, bottom: number, cellSize: number): THREE.Vector2[][] {
  const cells = new Map<string, THREE.Vector2>()
  const local = new THREE.Matrix4()
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  const mark = (x: number, z: number) => {
    const u = Math.floor(x / cellSize), v = Math.floor(z / cellSize)
    const key = `${u},${v}`
    if (!cells.has(key)) cells.set(key, new THREE.Vector2(u, v))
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
        mark(a.x, a.z)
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
    clusters.push(cluster)
  }
  return clusters
}

/** A single batch covers recessed bases, individual feet and the rug pile. */
export function furnitureContacts(items: FloorFurniture[], withAo: boolean, daylightStrength = 1, listing = false): THREE.Mesh | null {
  const positions: number[] = [], uvs: number[] = [], strengths: number[] = [], capsules: number[] = [], footprints: number[] = []
  const extents: number[] = []
  const meshes = listing ? items : items.filter(({ rug }) => !rug)
  const rugs = items.filter(({ rug }) => rug)
  // A broader penumbra is visible beyond the base of solid sofas and cabinets
  // in rooms lit by a window, where the opaque footprint hides the contact center.
  const daylightPenumbra = daylightStrength > 1
  const footprintPadding = daylightPenumbra ? 0.23 : 0.14
  const footprintStrength = daylightPenumbra ? 0.39 : 0.28
  const worldToRug = new THREE.Matrix4()
  const p = new THREE.Vector3()

  for (const { holder, bounds, tabletop, rug: isRug, skirt } of meshes) {
    const { min, max } = bounds
    const width = max.x - min.x, depth = max.z - min.z
    if (width < 0.015 || depth < 0.015 || min.y > 0.18) continue
    holder.updateMatrixWorld(true)
    const floorY = holder.getWorldPosition(p).y
    const inverse = holder.matrixWorld.clone().invert()

    const patch = (x: number, z: number, hw: number, hd: number, strength: number, angle = 0, segment = 0, footprint = 0): void => {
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
            footprints.push(footprint)
            if (listing) extents.push(hw, hd)
          }
        }
      }
      append(polygon, floorY + 0.0015)
      if (tabletop || isRug) return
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

    const midX = (min.x + max.x) / 2, midZ = (min.z + max.z) / 2
    if (isRug) {
      patch(midX, midZ, width / 2 + 0.035, depth / 2 + 0.035, 0.63, 0, 0, 1)
      continue
    }
    if (listing) {
      // Separate the narrow shadow at the skirt from softer occlusion under open furniture.
      const pad = skirt ? 0.055 : 0.14
      patch(midX, midZ, width / 2 + pad, depth / 2 + pad, skirt ? 0.91 : 0.29, 0, 0, skirt ? 2 : 0)
    } else {
      patch(midX, midZ, width / 2 + footprintPadding, depth / 2 + footprintPadding, footprintStrength)
      if (Math.min(width, depth) < 0.13) continue
    }
    const cellSize = listing ? 0.025 : CELL_SIZE
    for (const cluster of contactClusters(holder, inverse, min.y + (listing ? 0.018 : 0.025), cellSize)) {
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
      const x = (center.x + 0.5) * cellSize, z = (center.y + 0.5) * cellSize
      if (across * cellSize > (listing ? 0.15 : 0.18)) {
        if (listing && !skirt) {
          // Fit the actual lower plinth instead of the overhanging tabletop.
          const rounded = !cluster.some((point) => {
            const dx = point.x - center.x, dz = point.y - center.y
            return Math.abs(dx * c + dz * s) > along * 0.79 && Math.abs(-dx * s + dz * c) > across * 0.79
          })
          patch(x, z, (along + 0.5) * cellSize + 0.048, (across + 0.5) * cellSize + 0.048, 0.85, angle, 0, rounded ? 5 : 3)
        }
        continue
      }
      const elongated = along > 2 * (across + 0.5)
      const support = ((elongated ? across : Math.max(along, across)) + 0.5) * cellSize
      const radius = listing ? support + 0.050 : Math.max(0.044, 1.5 * support)
      const segment = elongated ? Math.max(0, (along - across) * cellSize) : 0
      patch(x, z, radius + segment, radius, listing ? 0.94 : 0.36, angle, segment, listing ? 4 : 0)
    }
  }

  if (!positions.length) return null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('strength', new THREE.Float32BufferAttribute(strengths, 1))
  geometry.setAttribute('capsule', new THREE.Float32BufferAttribute(capsules, 1))
  geometry.setAttribute('footprint', new THREE.Float32BufferAttribute(footprints, 1))
  if (listing) geometry.setAttribute('extent', new THREE.Float32BufferAttribute(extents, 2))
  const material = new THREE.ShaderMaterial({
    uniforms: { daylight: new THREE.Uniform(0), daylightStrength: new THREE.Uniform(daylightStrength) },
    vertexShader: `
      attribute float strength;
      attribute float capsule;
      attribute float footprint;
      ${listing ? 'attribute vec2 extent; varying vec2 shadowExtent;' : ''}
      varying vec2 shadowUv;
      varying float shadowStrength;
      varying float shadowCapsule;
      varying float shadowFootprint;
      void main() {
        shadowUv = uv;
        shadowStrength = strength;
        shadowCapsule = capsule;
        shadowFootprint = footprint;
        ${listing ? 'shadowExtent = extent;' : ''}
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
      ${listing ? 'varying vec2 shadowExtent;' : ''}
      void main() {
        vec2 shape = abs(shadowUv);
        shape.x = max(0.0, shape.x - shadowCapsule) / (1.0 - shadowCapsule);
        float radius = length(shape);
        float contact = min(0.9, shadowStrength * mix(1.0, 1.13 * daylightStrength, daylight));
        float opacity = contact * (1.0 - smoothstep(0.2, 1.0, radius));
        ${listing ? `
          if (shadowFootprint > 0.5 && shadowFootprint < 3.5) {
            float fade = shadowFootprint < 1.5 ? 0.038 : shadowFootprint < 2.5 ? 0.070 : 0.064;
            // A rounded corner keeps the fades soft in both directions.
            vec2 edge = clamp((1.0 - shape) * shadowExtent / fade, 0.0, 1.0);
            opacity = shadowStrength * smoothstep(0.0, 1.0, edge.x) * smoothstep(0.0, 1.0, edge.y);
          } else if (shadowFootprint > 4.5) {
            vec2 base = shadowExtent - vec2(0.048);
            float outside = (length(shape * shadowExtent / base) - 1.0) * min(base.x, base.y);
            opacity = shadowStrength * (1.0 - smoothstep(-0.020, 0.048, outside));
          } else if (shadowFootprint > 3.5) {
            float core = max(0.06, (shadowExtent.y - 0.054) / shadowExtent.y);
            opacity = shadowStrength * (1.0 - smoothstep(core, 1.0, radius));
          }
        ` : ''}
        gl_FragColor = vec4(0.0, 0.0, 0.0, opacity);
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
