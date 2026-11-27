import * as THREE from 'three'
import { clipHalfPlane } from '../builder/geo'
import type { V2 } from '../model/spec'
import { RUG_HEIGHT } from './procedural/living'

export interface FloorFurniture {
  holder: THREE.Group
  bounds: THREE.Box3
  rug: boolean
  tabletop?: boolean
}

/** A single batch covers recessed bases, individual feet and the rug pile. */
export function furnitureContacts(items: FloorFurniture[], withAo: boolean): THREE.Mesh | null {
  const strengthScale = withAo ? 0.78 : 1
  const positions: number[] = [], uvs: number[] = [], strengths: number[] = []
  const meshes = items.filter(({ rug }) => !rug)
  const rugs = items.filter(({ rug }) => rug)
  const worldToRug = new THREE.Matrix4()
  const p = new THREE.Vector3()
  const sample = new THREE.Vector3()

  for (const { holder, bounds, tabletop } of meshes) {
    const { min, max } = bounds
    const width = max.x - min.x, depth = max.z - min.z
    if (width < 0.015 || depth < 0.015 || min.y > 0.18) continue
    holder.updateMatrixWorld(true)
    const floorY = holder.getWorldPosition(p).y
    const inverse = holder.matrixWorld.clone().invert()

    const patch = (x: number, z: number, hw: number, hd: number, strength: number): void => {
      const corners: V2[] = [[x - hw, z - hd], [x - hw, z + hd], [x + hw, z + hd], [x + hw, z - hd]]
      const polygon = corners.map(([px, pz]): V2 => {
        p.set(px, 0, pz).applyMatrix4(holder.matrixWorld)
        return [p.x, p.z]
      })
      const append = (poly: V2[], y: number): void => {
        for (let i = 1; i + 1 < poly.length; i++) {
          for (const [px, pz] of [poly[0], poly[i], poly[i + 1]]) {
            positions.push(px, y, pz)
            p.set(px, y, pz).applyMatrix4(inverse)
            uvs.push((p.x - x) / hw, (p.z - z) / hd)
            strengths.push(strength * strengthScale)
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

    const cells = new Map<number, THREE.Vector2>()
    const grid = 8
    holder.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      const local = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)
      const geometry = mesh.geometry
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      if (!geometry.boundingBox || geometry.boundingBox.clone().applyMatrix4(local).min.y > min.y + 0.035) return
      const vertices = geometry.getAttribute('position')
      for (let i = 0; i < vertices.count; i++) {
        sample.fromBufferAttribute(vertices, i).applyMatrix4(local)
        if (sample.y > min.y + 0.025) continue
        const u = THREE.MathUtils.clamp(Math.floor((sample.x - min.x) / width * grid), 0, grid - 1)
        const v = THREE.MathUtils.clamp(Math.floor((sample.z - min.z) / depth * grid), 0, grid - 1)
        const key = u + v * grid
        if (!cells.has(key)) cells.set(key, new THREE.Vector2(sample.x, sample.z))
      }
    })

    const solidBase = cells.size >= 15
    patch((min.x + max.x) / 2, (min.z + max.z) / 2, width * 0.5 + 0.09, depth * 0.5 + 0.09, solidBase ? 0.48 : 0.29)
    if (!solidBase && Math.min(width, depth) > 0.13) {
      for (const foot of cells.values()) patch(foot.x, foot.y, 0.072, 0.072, 0.36)
    }
  }

  if (!positions.length) return null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('strength', new THREE.Float32BufferAttribute(strengths, 1))
  const material = new THREE.ShaderMaterial({
    uniforms: { daylight: new THREE.Uniform(0) },
    vertexShader: `
      attribute float strength;
      varying vec2 shadowUv;
      varying float shadowStrength;
      void main() {
        shadowUv = uv;
        shadowStrength = strength;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float daylight;
      varying vec2 shadowUv;
      varying float shadowStrength;
      void main() {
        vec2 shape = abs(shadowUv);
        float radius = sqrt(dot(shape * shape, shape * shape));
        float contact = shadowStrength * mix(1.0, 1.45, daylight);
        gl_FragColor = vec4(0.0, 0.0, 0.0, contact * (1.0 - smoothstep(0.45, 1.0, radius)));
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
