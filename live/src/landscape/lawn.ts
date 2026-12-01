import { finishSlices } from '../engine/sceneWork'
import * as THREE from 'three'
import { createInstanceBatch, instanceGeometry, releaseInstanceIndex } from '../engine/instances'
import { mulberry } from '../builder/geo'
import type { GroundFn } from './terrain'
import type { V2, ViewSpec } from '../model/spec'

// Lawn: instanced clumps of real blades with per-instance colour and a vertex-shader breeze.
// Density is highest around the house and the hero lawn, fading toward the forest edge.
// The clumps are partitioned into 8 m chunks so each InstancedMesh gets a tight bounding sphere and the
// renderer can frustum-cull the parts of the lawn that are off screen (a single 70k-clump mesh never culls).

export interface LawnOpts {
  ground: GroundFn
  lawnAt: (x: number, z: number) => number | boolean
  count: number
  centre: V2
  radius: number
  foregrounds?: [V2, V2][]
  renderer?: THREE.WebGLRenderer
  compact?: boolean
  phoneLod?: boolean
  movingView?: (camera: THREE.Camera) => boolean
  detailView?: ViewSpec
}

export type Lawn = THREE.Group & { setDetailView?: (view?: ViewSpec) => void }

/** chunk edge in metres: small enough to cull, large enough to keep the draw-call count sane */
const CHUNK = 8

function bladeClump(blades: number, pointedTip = false): THREE.BufferGeometry {
  const rnd = mulberry(4242)
  const pos: number[] = [], nrm: number[] = [], h01: number[] = []
  const idx: number[] = []
  for (let b = 0; b < blades; b++) {
    const a = rnd() * Math.PI * 2
    const ox = Math.cos(a) * rnd() * 0.07, oz = Math.sin(a) * rnd() * 0.07
    const h = 0.033 + rnd() * 0.035
    const w = 0.0055 + rnd() * 0.003
    const face = rnd() * Math.PI
    const sx = Math.cos(face), sz = Math.sin(face)
    const bend = (rnd() - 0.5) * 0.05
    const seg = 2
    const base = pos.length / 3
    for (let i = 0; i <= seg; i++) {
      const t = i / seg
      const ww = w * (1 - t * 0.92)
      const bx = ox + bend * t * t * -sz, bz = oz + bend * t * t * sx
      if (pointedTip && i === seg) {
        pos.push(bx, h, bz)
        nrm.push(-sz * 0.18, 1, sx * 0.18)
        h01.push(1)
      } else {
        pos.push(bx - sx * ww, h * t, bz - sz * ww, bx + sx * ww, h * t, bz + sz * ww)
        nrm.push(-sz * 0.18, 1, sx * 0.18, -sz * 0.18, 1, sx * 0.18)
        h01.push(t, t)
      }
    }
    idx.push(base, base + 1, base + 3, base, base + 3, base + 2)
    if (pointedTip) idx.push(base + 2, base + 3, base + 4)
    else idx.push(base + 2, base + 3, base + 5, base + 2, base + 5, base + 4)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('h01', new THREE.Float32BufferAttribute(h01, 1))
  g.setIndex(idx)
  return g
}

/** The bend between the base and tip is subpixel at this distance. Keep each
 * blade's position, width, material and wind and omit only its middle section. */
function addFarBlades(batch: ReturnType<typeof createInstanceBatch>, source: THREE.BufferGeometry,
  renderer: THREE.WebGLRenderer, pointed: boolean): void {
  const geometry = instanceGeometry(source)
  const stride = pointed ? 5 : 6
  const indices = []
  for (let start = 0; start < source.getAttribute('position').count; start += stride) {
    indices.push(start, start + 1, start + 4)
    if (!pointed) indices.push(start + 1, start + 5, start + 4)
  }
  geometry.setIndex(indices)
  batch.addLOD(geometry, batch.material, 9)
  const lower = batch.LODinfo.render.levels[1].object
  lower.name = batch.name + ' (distance LOD)'
  lower.receiveShadow = true
  releaseInstanceIndex(lower, renderer)
}

export const windUniforms = { uTime: { value: 0 }, uWind: { value: 1 } }

/** one material for every chunk: the colour variation rides on the instance colour, the breeze on the shader */
function bladeMaterial(mobile: boolean, dense = false): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, side: THREE.DoubleSide })
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windUniforms.uTime
    sh.uniforms.uWind = windUniforms.uWind
    sh.vertexShader = 'attribute float h01;\nuniform float uTime;\nuniform float uWind;\nvarying float vH;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vH = h01;
        #if defined USE_INSTANCING || defined USE_INSTANCING_INDIRECT
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 ip = vec3(0.0);
        #endif
        float w = sin(uTime * 1.7 + ip.x * 0.35 + ip.z * 0.21) * 0.5 + sin(uTime * 3.1 + ip.x * 1.3) * 0.25;
        transformed.x += w * 0.035 * h01 * h01 * uWind;
        transformed.z += w * 0.02 * h01 * h01 * uWind;`)
    if (mobile || dense) {
      sh.vertexShader = sh.vertexShader.replace('float w =', `
        float fade = 1.0 - smoothstep(${dense ? '7.0, 12.0' : '13.0, 23.0'}, length(ip - cameraPosition));
        transformed.y *= fade;
        float w =`)
    }
    sh.fragmentShader = 'varying float vH;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(0.046, 0.065, 0.021), vec3(0.083, 0.128, 0.038), smoothstep(0.0, 0.95, vH));`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;')
  }
  mat.customProgramCacheKey = () => `lawnBlades-${mobile}-${dense}`
  return mat
}

interface Chunk { m: number[]; c: number[] }

export function buildLawn(o: LawnOpts): Lawn {
  return finishSlices(buildLawnSlices(o))
}

export function* buildLawnSlices(o: LawnOpts): Generator<void, Lawn> {
  const rnd = mulberry(77)
  const axis = new THREE.Vector3(0, 1, 0)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3()
  const col = new THREE.Color()
  const chunks = new Map<string, Chunk>()
  let n = 0, guard = 0
  const foregrounds = o.foregrounds ?? []
  while (n < o.count && guard++ < o.count * 8) {
    if (guard % 256 === 0) yield
    const angle = rnd() * Math.PI * 2, radius = Math.sqrt(rnd())
    let x = o.centre[0] + Math.cos(angle) * radius * o.radius
    let z = o.centre[1] + Math.sin(angle) * radius * o.radius * 0.9 + (rnd() < 0.35 ? 6 : 0)
    if (foregrounds.length && rnd() < 0.47) {
      const [a, b] = foregrounds[Math.floor(rnd() * foregrounds.length)]
      const t = rnd()
      x = THREE.MathUtils.lerp(a[0], b[0], t) + Math.cos(angle) * radius * 7
      z = THREE.MathUtils.lerp(a[1], b[1], t) + Math.sin(angle) * radius * 7
    }
    const cover = Number(o.lawnAt(x, z))
    if (cover <= 0 || (cover < 1 && rnd() > cover)) continue
    q.setFromAxisAngle(axis, rnd() * Math.PI * 2)
    const sc = 0.8 + rnd() * 0.7
    s.set(sc, sc * (0.6 + rnd() * 0.8) * (0.37 + 0.63 * cover), sc)
    t.set(x, o.ground(x, z) - 0.01, z)
    m4.compose(t, q, s)
    // per-clump colour variation: lush green with occasional yellowed patches
    const k = rnd()
    const hue = rnd(), value = 0.82 + rnd() * 0.34
    const patch = Math.sin(x * 0.77 + z * 0.36) * Math.cos(z * 0.88 - x * 0.19)
    col.setRGB(value * (0.86 + hue * 0.25 + (1 - cover) * 0.24 - patch * 0.05),
      value * (0.94 + k * 0.10 + patch * 0.07), value * (0.82 + k * 0.29))
    const key = o.renderer ? 'lawn' : `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`
    let chunk = chunks.get(key)
    if (!chunk) { chunk = { m: [], c: [] }; chunks.set(key, chunk) }
    m4.toArray(chunk.m, chunk.m.length)
    chunk.c.push(col.r, col.g, col.b)
    n++
  }

  const group: Lawn = new THREE.Group()
  group.name = 'lawn'
  if (n === 0) return group
  const geo = bladeClump(o.compact ? 4 : o.renderer ? 6 : 9, o.compact)
  const mat = bladeMaterial(!!o.renderer)

  let complete = false
  try {
    for (const chunk of chunks.values()) {
      const count = chunk.c.length / 3
      const batch = o.renderer ? createInstanceBatch(geo, mat, count, o.renderer) : null
      const im = batch ?? new THREE.InstancedMesh(geo, mat, count)
      group.add(im)
      for (let i = 0; i < count; i++) {
        if (i % 256 === 0) yield
        m4.fromArray(chunk.m, i * 16)
        im.setMatrixAt(i, m4)
        col.setRGB(chunk.c[i * 3], chunk.c[i * 3 + 1], chunk.c[i * 3 + 2])
        im.setColorAt(i, col)
      }
      if (batch) {
        const eye = new THREE.Vector3(), position = new THREE.Vector3()
        batch.onFrustumEnter = (i, camera) => {
          eye.setFromMatrixPosition(camera.matrixWorld)
          position.fromArray(chunk.m, i * 16 + 12)
          const distanceSq = position.distanceToSquared(eye)
          if (distanceSq >= 23 ** 2) return false
          if (!o.movingView?.(camera)) return true
          const bladePixels = 0.03 * o.renderer!.domElement.height * camera.projectionMatrix.elements[5] / Math.max(0.1, Math.sqrt(distanceSq))
          const keep = 0.32 + 0.68 * THREE.MathUtils.smoothstep(bladePixels, 1.2, 3.5)
          return (i * 0.61803398875) % 1 < keep
        }
        batch.computeBVH({ margin: 0.05 })
      } else if (im instanceof THREE.InstancedMesh) {
        im.instanceMatrix.needsUpdate = true
        if (im.instanceColor) im.instanceColor.needsUpdate = true
        im.userData.full = count
      }
      im.castShadow = false
      im.receiveShadow = true
      im.frustumCulled = true
      // sphere around this chunk's own instances, otherwise culling would use the whole lawn's extent
      im.computeBoundingSphere()
      im.name = 'lawnBlades'
      if (batch && o.phoneLod) addFarBlades(batch, geo, o.renderer!, false)
    }
    if (!o.compact && o.detailView) {
      const capacity = 8200
      const geometry = bladeClump(6, true)
      const material = bladeMaterial(false, true)
      const batch = o.phoneLod && o.renderer ? createInstanceBatch(geometry, material, capacity, o.renderer) : null
      const detail = batch ?? new THREE.InstancedMesh(geometry, material, capacity)
      detail.name = 'near lawn blades'
      detail.userData.ownsBatchGeometry = true
      if (batch) {
        addFarBlades(batch, geometry, o.renderer!, true)
        const eye = new THREE.Vector3(), position = new THREE.Vector3(), transform = new THREE.Matrix4()
        batch.onFrustumEnter = (i, camera) => {
          batch.getMatrixAt(i, transform)
          position.setFromMatrixPosition(transform)
          return position.distanceToSquared(eye.setFromMatrixPosition(camera.matrixWorld)) < 12 ** 2
        }
      }
      detail.addEventListener('dispose', () => material.dispose())
      detail.receiveShadow = true
      if (detail instanceof THREE.InstancedMesh) detail.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      group.add(detail)
      let station = ''
      function* setDetailView(view: ViewSpec | undefined) {
        const enabled = view?.mode === 'orbit' && view.id !== 'aerial'
        detail.visible = enabled
        if (!enabled || !view) return
        const [x, , z] = view.pos
        const key = `${view.id}:${x}:${z}`
        if (station === key) return
        station = key
        const direction = Math.atan2(view.target[2] - z, view.target[0] - x)
        const random = mulberry(9941)
        let n = 0
        for (let i = 0; i < 12300 && n < capacity; i++) {
          if (i % 256 === 0) yield
          // Close blades are concentrated in the photographed half of the lawn.
          const a = direction + (random() - 0.5) * Math.PI * 1.36
          const r = 12 * Math.sqrt(random())
          const px = x + r * Math.cos(a), pz = z + r * Math.sin(a)
          const cover = Number(o.lawnAt(px, pz))
          if (cover < 0.55 || random() > cover) continue
          q.setFromAxisAngle(axis, random() * Math.PI * 2)
          const width = 0.75 + random() * 0.54
          s.set(width, 0.6 + random() * 0.8, width)
          t.set(px, o.ground(px, pz) - 0.018, pz)
          detail.setMatrixAt(n, m4.compose(t, q, s))
          const value = 0.79 + random() * 0.30
          detail.setColorAt(n++, col.setRGB(value * (0.88 + random() * 0.19), value, value * (0.84 + random() * 0.22)))
        }
        if (batch) {
          batch.userData.full = n
          for (let i = 0; i < capacity; i++) batch.setActiveAt(i, i < n)
        } else if (detail instanceof THREE.InstancedMesh) {
          detail.count = n
          detail.instanceMatrix.needsUpdate = true
          if (detail.instanceColor) detail.instanceColor.needsUpdate = true
        }
        detail.computeBoundingSphere()
      }
      group.setDetailView = (view) => finishSlices(setDetailView(view))
      yield* setDetailView(o.detailView)
    }
    complete = true
    return group
  } finally {
    if (!complete) {
      for (const child of group.children) {
        const mesh = child as THREE.InstancedMesh | ReturnType<typeof createInstanceBatch>
        mesh.dispose()
        mesh.geometry.dispose()
      }
      geo.dispose()
      mat.dispose()
    }
  }
}

/** Thin and cull desktop grass in 3D so the aerial views rely on the texture. */
export function updateLawnLod(lawn: THREE.Object3D, eye: THREE.Vector3, density = 1): void {
  for (const c of lawn.children) {
    const im = c as THREE.InstancedMesh
    if (!im.isInstancedMesh || !im.boundingSphere || im.userData.full === undefined) continue
    const d = Math.max(0, im.boundingSphere.center.distanceTo(eye) - im.boundingSphere.radius)
    const share = 1 - THREE.MathUtils.smoothstep(d, 12, 25)
    im.count = Math.round((im.userData.full as number) * share * density)
    im.visible = im.count > 0
  }
}
