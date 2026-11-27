import * as THREE from 'three'
import { createInstanceBatch } from '../engine/instances'
import { mulberry } from '../builder/geo'
import type { GroundFn } from './terrain'
import type { V2 } from '../model/spec'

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
}

/** chunk edge in metres: small enough to cull, large enough to keep the draw-call count sane */
const CHUNK = 8

function bladeClump(blades: number): THREE.BufferGeometry {
  const rnd = mulberry(4242)
  const pos: number[] = [], nrm: number[] = [], h01: number[] = []
  const idx: number[] = []
  for (let b = 0; b < blades; b++) {
    const a = rnd() * Math.PI * 2
    const ox = Math.cos(a) * rnd() * 0.07, oz = Math.sin(a) * rnd() * 0.07
    const h = 0.045 + rnd() * 0.05
    const w = 0.004 + rnd() * 0.0025
    const face = rnd() * Math.PI
    const sx = Math.cos(face), sz = Math.sin(face)
    const bend = (rnd() - 0.5) * 0.05
    const seg = 2
    const base = pos.length / 3
    for (let i = 0; i <= seg; i++) {
      const t = i / seg
      const ww = w * (1 - t * 0.92)
      const bx = ox + bend * t * t * -sz, bz = oz + bend * t * t * sx
      pos.push(bx - sx * ww, h * t, bz - sz * ww, bx + sx * ww, h * t, bz + sz * ww)
      nrm.push(-sz * 0.4, 0.92, sx * 0.4, -sz * 0.4, 0.92, sx * 0.4)
      h01.push(t, t)
    }
    for (let i = 0; i < seg; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('h01', new THREE.Float32BufferAttribute(h01, 1))
  g.setIndex(idx)
  return g
}

export const windUniforms = { uTime: { value: 0 }, uWind: { value: 1 } }

/** one material for every chunk: the colour variation rides on the instance colour, the breeze on the shader */
function bladeMaterial(mobile: boolean): THREE.MeshStandardMaterial {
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
    if (mobile) {
      sh.vertexShader = sh.vertexShader.replace('float w =', `
        float fade = 1.0 - smoothstep(13.0, 23.0, length(ip - cameraPosition));
        transformed.y *= fade;
        float w =`)
    }
    sh.fragmentShader = 'varying float vH;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(0.38, 0.46, 0.2), vec3(0.78, 0.90, 0.57), vH);`)
  }
  mat.customProgramCacheKey = () => mobile ? 'lawnBlades-mobile' : 'lawnBlades'
  return mat
}

interface Chunk { m: number[]; c: number[] }

export function buildLawn(o: LawnOpts): THREE.Group {
  const rnd = mulberry(77)
  const axis = new THREE.Vector3(0, 1, 0)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), t = new THREE.Vector3()
  const col = new THREE.Color()
  const chunks = new Map<string, Chunk>()
  let n = 0, guard = 0
  const foregrounds = o.foregrounds ?? []
  while (n < o.count && guard++ < o.count * 8) {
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
    s.set(sc, sc * (0.8 + rnd() * 0.6) * (0.37 + 0.63 * cover), sc)
    t.set(x, o.ground(x, z) - 0.01, z)
    m4.compose(t, q, s)
    // per-clump colour variation: lush green with occasional yellowed patches
    const k = rnd()
    col.setHSL(0.22 + k * 0.04 - (1 - cover) * 0.09, (0.5 + rnd() * 0.18) * (0.72 + cover * 0.28), 0.3 + rnd() * 0.1)
    const key = o.renderer ? 'lawn' : `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`
    let chunk = chunks.get(key)
    if (!chunk) { chunk = { m: [], c: [] }; chunks.set(key, chunk) }
    m4.toArray(chunk.m, chunk.m.length)
    chunk.c.push(col.r, col.g, col.b)
    n++
  }

  const group = new THREE.Group()
  group.name = 'lawn'
  if (n === 0) return group
  const geo = bladeClump(o.compact ? 4 : o.renderer ? 6 : 9)
  const mat = bladeMaterial(!!o.renderer)

  for (const chunk of chunks.values()) {
    const count = chunk.c.length / 3
    const batch = o.renderer ? createInstanceBatch(geo, mat, count, o.renderer) : null
    const im = batch ?? new THREE.InstancedMesh(geo, mat, count)
    for (let i = 0; i < count; i++) {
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
        return position.distanceToSquared(eye) < 23 ** 2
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
    group.add(im)
  }
  return group
}

/** Thin and cull desktop grass in 3D so the aerial views rely on the texture. */
export function updateLawnLod(lawn: THREE.Object3D, eye: THREE.Vector3): void {
  for (const c of lawn.children) {
    const im = c as THREE.InstancedMesh
    if (!im.isInstancedMesh || !im.boundingSphere || im.userData.full === undefined) continue
    const d = Math.max(0, im.boundingSphere.center.distanceTo(eye) - im.boundingSphere.radius)
    const share = 1 - THREE.MathUtils.smoothstep(d, 12, 25)
    im.count = Math.round((im.userData.full as number) * share)
    im.visible = im.count > 0
  }
}
