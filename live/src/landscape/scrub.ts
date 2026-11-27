import * as THREE from 'three'
import { mulberry } from '../builder/geo'
import { coastalTexture } from './coastalTextures'

export interface ScrubClump { x: number; y: number; z: number; rot: number; scale: number }

const VARIANTS = 4
let atlas: THREE.CanvasTexture | undefined

function scrubAtlas(): THREE.CanvasTexture {
  if (atlas) return atlas
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256 * VARIANTS
  const ctx = canvas.getContext('2d')!
  const leaves = coastalTexture('scrub').image as HTMLCanvasElement
  const rnd = mulberry(3119)
  // Composite existing sage and chaparral sprigs into a side and a crown view.
  for (let variant = 0; variant < VARIANTS; variant++) for (const top of [false, true]) {
    ctx.save()
    ctx.translate(top ? 384 : 128, variant * 256)
    const spread = [1.0, 0.83, 1.12, 0.90][variant]
    const squat = [0.94, 1.08, 0.65, 0.82][variant]
    const paint = (x: number, y: number, angle: number, w: number, h: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      ctx.drawImage(leaves, rnd() < 0.52 ? 0 : 256, 0, 256, 512, -w / 2, -h * 0.83, w, h)
      ctx.restore()
    }
    for (let i = 0; i < 65; i++) {
      const theta = rnd() * 2 * Math.PI, r = Math.sqrt(rnd())
      const x = Math.cos(theta) * r * 89 * spread
      if (top) paint(x, 128 + Math.sin(theta) * r * (70 + 7 * variant), theta + Math.PI / 2, 58 + rnd() * 33, 48 + rnd() * 53)
      else {
        const y = 229 - Math.sqrt(1 - (x / 113) ** 2) * (40 + rnd() * 65) * squat
        paint(x, y, x / 250 + (rnd() - 0.5) * 0.48, 58 + rnd() * 45, 71 + rnd() * 50)
      }
    }
    ctx.restore()
  }
  atlas = new THREE.CanvasTexture(canvas)
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 4
  return atlas
}

const materials = new Map<boolean, THREE.MeshStandardMaterial>()

/** Distant colonies share three crossed sides and a low crown card per instance. */
export function instanceScrub(list: ScrubClump[], msaa: boolean, rnd: () => number): THREE.InstancedMesh {
  let material = materials.get(msaa)
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      name: 'coastal scrub cards', map: scrubAtlas(), alphaTest: 0.43,
      alphaToCoverage: msaa, side: THREE.DoubleSide, roughness: 1,
    })
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = 'attribute float scrubVariant;\nattribute float scrubCrown;\nvarying float vCrown;\nvarying vec3 vScrubWorld;\n' + shader.vertexShader
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vMapUv.y = (vMapUv.y + scrubVariant) / ${VARIANTS}.0;
          vCrown = scrubCrown;
          vScrubWorld = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;`)
      shader.fragmentShader = 'varying float vCrown;\nvarying vec3 vScrubWorld;\n' + shader.fragmentShader
        .replace('#include <alphatest_fragment>', `
          float lookDown = abs(normalize(cameraPosition - vScrubWorld).y);
          diffuseColor.a *= mix(1.0, smoothstep(0.45, 0.80, lookDown), vCrown);
          #include <alphatest_fragment>`)
        .replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n normal *= faceDirection;')
    }
    materials.set(msaa, material)
  }
  const positions: number[] = [], uv: number[] = [], normals: number[] = [], indices: number[] = []
  const crowns: number[] = []
  const card = (corners: [number, number, number][], u: number) => {
    const first = positions.length / 3
    for (const [x, y, z] of corners) {
      positions.push(x, y, z)
      crowns.push(u === 0 ? 0 : 1)
      normals.push(x * 0.22, 1, z * 0.22)
    }
    uv.push(u + 0.005, 0.02, u + 0.495, 0.02, u + 0.495, 0.98, u + 0.005, 0.98)
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  const sides = 3
  for (let i = 0; i < sides; i++) {
    const angle = i * Math.PI / sides, x = Math.cos(angle) * 1.24, z = Math.sin(angle) * 1.24
    card([[-x, -0.1, -z], [x, -0.1, z], [x, 1.23, z], [-x, 1.23, -z]], 0)
  }
  card([[-1.08, 0.49, 1.08], [1.08, 0.49, 1.08], [1.08, 0.61, -1.08], [-1.08, 0.61, -1.08]], 0.5)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('scrubCrown', new THREE.Float32BufferAttribute(crowns, 1))
  const variants = new Float32Array(list.length)
  geo.setAttribute('scrubVariant', new THREE.InstancedBufferAttribute(variants, 1))
  geo.setIndex(indices)
  const mesh = new THREE.InstancedMesh(geo, material, list.length)
  mesh.name = 'hillside chaparral and sage'
  mesh.userData.ownsBatchGeometry = true
  mesh.receiveShadow = true
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3()
  const rotation = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), colour = new THREE.Color()
  for (const [i, p] of list.entries()) {
    rotation.setFromAxisAngle(up, p.rot)
    scale.set(p.scale * (0.7 + rnd() * 0.65), p.scale * (0.75 + rnd() * 0.62), p.scale)
    mesh.setMatrixAt(i, matrix.compose(position.set(p.x, p.y, p.z), rotation, scale))
    variants[i] = Math.floor(rnd() * VARIANTS)
    const value = 0.37 + rnd() * 0.20
    mesh.setColorAt(i, colour.setRGB(value * (0.67 + rnd() * 0.15), value * 0.81, value * (0.53 + rnd() * 0.23)))
  }
  mesh.computeBoundingSphere()
  return mesh
}
