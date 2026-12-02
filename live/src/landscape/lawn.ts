import { finishSlices } from '../engine/sceneWork'
import * as THREE from 'three'
import { createInstanceBatch, isInstanceBatch } from '../engine/instances'
import { mulberry } from '../builder/geo'
import type { GroundFn } from './terrain'
import type { V2, ViewSpec } from '../model/spec'

// Turf and meadow use crossed cutout cards with per-instance colour and a vertex-shader breeze.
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
  batchedDetail?: boolean
  alphaToCoverage?: boolean
  meadow?: boolean
  movingView?: (camera: THREE.Camera) => boolean
  detailView?: ViewSpec
}

export type Lawn = THREE.Group & { setDetailView?: (view?: ViewSpec) => void }

/** chunk edge in metres: small enough to cull, large enough to keep the draw-call count sane */
const CHUNK = 8

const GRASS_RANGE = 12
const VARIANTS = 3
const TILE_PIXELS = 128
const UV_MARGIN = 5 / TILE_PIXELS

let clumpAtlas: THREE.DataTexture | undefined

function grassAtlas(): THREE.DataTexture {
  if (clumpAtlas) return clumpAtlas
  const canvas = document.createElement('canvas')
  canvas.width = TILE_PIXELS * VARIANTS
  canvas.height = TILE_PIXELS
  const ctx = canvas.getContext('2d')!
  for (let variant = 0; variant < VARIANTS; variant++) {
    const random = mulberry(6701 + variant * 79)
    ctx.save()
    ctx.translate(variant * TILE_PIXELS, 0)
    for (let i = 0; i < 22; i++) {
      const root = 64 + (random() - 0.5) * 72
      const tip = THREE.MathUtils.clamp(root + (random() - 0.5) * 79, 8, 120)
      const top = 10 + random() * 79
      const width = 0.8 + random() * 1.8
      const dry = random() < 0.1
      const green = Math.round(95 + random() * 30)
      const color = ctx.createLinearGradient(0, 123, 0, top)
      color.addColorStop(0, 'rgb(65, 77, 35)')
      color.addColorStop(0.48, dry ? 'rgb(140, 128, 65)' : `rgb(${green - 21}, ${green}, ${Math.round(green * 0.48)})`)
      color.addColorStop(1, dry ? 'rgb(155, 140, 79)' : `rgb(${green + 3}, ${green + 14}, ${Math.round(green * 0.58)})`)
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(root - width, 123)
      ctx.quadraticCurveTo(root - width, top + (123 - top) * 0.46, tip, top)
      ctx.quadraticCurveTo(root + width * 1.6, top + (123 - top) * 0.38, root + width, 123)
      ctx.fill()
    }
    ctx.restore()
  }
  // Extend the blade colour into transparent pixels so the mip chain has no dark fringe.
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3]) continue
    image.data[i] = 87
    image.data[i + 1] = 107
    image.data[i + 2] = 49
  }
  // Canvas premultiplies transparent pixels, so upload the straight-alpha bytes.
  const stride = canvas.width * 4
  const pixels = new Uint8Array(image.data.length)
  for (let y = 0; y < canvas.height; y++) {
    pixels.set(image.data.subarray(y * stride, (y + 1) * stride), (canvas.height - 1 - y) * stride)
  }
  const texture = new THREE.DataTexture(pixels, canvas.width, canvas.height)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.generateMipmaps = true
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return clumpAtlas = texture
}

function clumpCards(meadow: boolean): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], indices: number[] = []
  const halfWidth = meadow ? 0.105 : 0.081
  const height = meadow ? 0.113 : 0.072
  for (let i = 0; i < 2; i++) {
    const angle = i * Math.PI * 0.5
    const x = Math.cos(angle), z = Math.sin(angle), offset = position.length / 3
    position.push(-x * halfWidth, 0, -z * halfWidth, x * halfWidth, 0, z * halfWidth,
      -x * halfWidth, height, -z * halfWidth, x * halfWidth, height, z * halfWidth)
    for (let j = 0; j < 4; j++) normal.push(-z * 0.21, 0.978, x * 0.21)
    const left = UV_MARGIN / VARIANTS, right = (1 - UV_MARGIN) / VARIANTS
    uv.push(left, UV_MARGIN, right, UV_MARGIN, left, 1 - UV_MARGIN, right, 1 - UV_MARGIN)
    indices.push(offset, offset + 1, offset + 3, offset, offset + 3, offset + 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  return geometry
}

export const windUniforms = { uTime: { value: 0 }, uWind: { value: 1 } }

function grassMaterial(alphaToCoverage: boolean): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: grassAtlas(), roughness: 0.92, side: THREE.DoubleSide, alphaTest: 0.32, alphaToCoverage,
  })
  mat.userData.foliageCoverage = true
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, windUniforms)
    sh.vertexShader = 'uniform float uTime;\nuniform float uWind;\nvarying float vGrassHeight;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGrassHeight = uv.y;
        #if defined USE_INSTANCING || defined USE_INSTANCING_INDIRECT
          vec3 root = instanceMatrix[3].xyz;
        #else
          vec3 root = vec3(0.0);
        #endif
        vec3 worldRoot = (modelMatrix * vec4(root, 1.0)).xyz;
        float seed = fract(dot(worldRoot.xz, vec2(0.75487767, 0.56984029)));
        vMapUv.x += floor(seed * ${VARIANTS}.0) / ${VARIANTS}.0;
        // Randomize the disappearance distance so the short clumps grade into the turf.
        float fade = 1.0 - smoothstep(7.0 + seed * 2.0, ${GRASS_RANGE}.0, distance(worldRoot, cameraPosition));
        float w = sin(uTime * 1.7 + root.x * 0.35 + root.z * 0.21) * 0.66
                + sin(uTime * 3.1 + root.x * 1.3) * 0.23;
        float bend = w * vGrassHeight * vGrassHeight * fade * uWind;
        transformed.xz += bend * vec2(0.030, 0.020);
        transformed.y *= fade;
        transformed.xz *= fade;`)
    sh.fragmentShader = 'varying float vGrassHeight;\n' + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
        /(getDirectionalLightInfo[\s\S]*?)(RE_Direct\()/,
        `$1reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3(1.0, 0.97, 0.52)
          * (pow(max(dot(directLight.direction, -geometryViewDir), 0.0), 2.0) * vGrassHeight * vGrassHeight * 0.37);
        $2`,
      ))
  }
  mat.customProgramCacheKey = () => 'lawn-cards'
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
  const geo = clumpCards(!!o.meadow)
  const mat = grassMaterial(!!o.alphaToCoverage)

  let complete = false
  try {
    for (const chunk of chunks.values()) {
      const count = chunk.c.length / 3
      const batch = o.renderer ? createInstanceBatch(geo, mat, count, o.renderer) : null
      const im = batch ?? new THREE.InstancedMesh(geo, mat, count)
      if (group.children.length === 0) {
        im.addEventListener('dispose', () => mat.dispose())
        if (!batch) im.userData.ownsBatchGeometry = true
      }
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
          if (distanceSq >= GRASS_RANGE ** 2) return false
          if (!o.movingView?.(camera)) return true
          const bladePixels = 0.06 * o.renderer!.domElement.height * camera.projectionMatrix.elements[5] / Math.max(0.1, Math.sqrt(distanceSq))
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
      im.name = 'lawn cards'
      im.userData.rasterOnly = true
    }
    if (!o.compact && o.detailView) {
      const capacity = 8200
      const geometry = clumpCards(!!o.meadow)
      const material = mat
      const batch = o.batchedDetail && o.renderer ? createInstanceBatch(geometry, material, capacity, o.renderer) : null
      const detail = batch ?? new THREE.InstancedMesh(geometry, material, capacity)
      detail.name = 'near lawn cards'
      detail.userData.ownsBatchGeometry = true
      if (batch) {
        const eye = new THREE.Vector3(), position = new THREE.Vector3(), transform = new THREE.Matrix4()
        batch.onFrustumEnter = (i, camera) => {
          batch.getMatrixAt(i, transform)
          position.setFromMatrixPosition(transform)
          return position.distanceToSquared(eye.setFromMatrixPosition(camera.matrixWorld)) < GRASS_RANGE ** 2
        }
      }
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
        batch?.disposeBVH()
        const direction = Math.atan2(view.target[2] - z, view.target[0] - x)
        const random = mulberry(9941)
        let n = 0
        for (let i = 0; i < 12300 && n < capacity; i++) {
          if (i % 256 === 0) yield
          // Close clumps are concentrated in the photographed half of the lawn.
          const a = direction + (random() - 0.5) * Math.PI * 1.36
          const r = GRASS_RANGE * Math.sqrt(random())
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
          if (n > 0) batch.computeBVH({ margin: 0.05 })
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
    if (!im.isInstancedMesh || isInstanceBatch(im) || !im.boundingSphere || im.userData.full === undefined) continue
    const d = Math.max(0, im.boundingSphere.center.distanceTo(eye) - im.boundingSphere.radius)
    const share = 1 - THREE.MathUtils.smoothstep(d, 8, GRASS_RANGE)
    im.count = Math.round((im.userData.full as number) * share * density)
    im.visible = im.count > 0
  }
}
