import * as THREE from 'three'
import type { FurnMats, Part } from './kit'
import { box, cyl, lathe, mergeByMaterial, rbox, tinted, tube } from './kit'
import { makeVase } from './procedural/decor'

export type Prop = 'book' | 'vase' | 'branchVase' | 'candle' | 'bowl' | 'board' | 'kettle' | 'lemon' | 'plant' | 'tray' | 'basket' | 'towels'
export type Size = [width: number, height: number, depth: number]
export type LoadProp = (prop: Prop) => Promise<THREE.Object3D | null>

/** Normalize scans and procedural shapes to the same physical footprint and contact plane. */
export async function stagingProp(prop: Prop, [w, h, d]: Size, m: FurnMats, load: LoadProp, tone?: string): Promise<THREE.Group> {
  const scan = tone && (prop === 'bowl' || prop === 'vase' || prop === 'branchVase' || prop === 'lemon') ? null : await load(prop)
  const content = scan ?? fallback(prop, m, tone)
  if (scan && tone && prop === 'kettle') content.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || Array.isArray(node.material) || !(node.material instanceof THREE.MeshStandardMaterial)) return
    node.material = tinted(node.material, new THREE.Color(tone).multiply(node.material.color).getStyle())
  })
  const oriented = new THREE.Group().add(content)
  if (scan && prop === 'book') content.rotation.z -= Math.PI / 2
  oriented.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(oriented)
  const size = bounds.getSize(new THREE.Vector3()), centre = bounds.getCenter(new THREE.Vector3())
  oriented.scale.set(w / size.x, h / size.y, d / size.z)
  oriented.position.set(-centre.x * oriented.scale.x, -bounds.min.y * oriented.scale.y, -centre.z * oriented.scale.z)
  const group = new THREE.Group().add(oriented)
  group.name = `staging:${prop}`
  return group
}

function fallback(prop: Prop, m: FurnMats, tone?: string): THREE.Group {
  const parts: Part[] = []
  switch (prop) {
    case 'branchVase':
      return makeVase({ branches: tone ? 1 : 4, seed: 17, tone }, m)
    case 'candle': {
      const jar = tinted(m.ceramic, '#aa7a50')
      parts.push(lathe([[0, 0], [0.46, 0], [0.5, 0.1], [0.5, 0.94], [0.46, 1], [0.4, 1], [0.4, 0.82], [0, 0.82]],
        0, 0, 0, jar, 20))
      parts.push(box(0.04, 0.08, 0.04, 0, 0.86, 0, m.blackMetal))
      break
    }
    case 'book': {
      const cover = tinted(m.linen, '#776a57')
      parts.push(box(1, 0.05, 0.78, 0, 0.025, 0, cover), box(1, 0.05, 0.78, 0, 0.225, 0, cover),
        box(0.97, 0.15, 0.72, 0, 0.125, 0, m.linen), box(1, 0.15, 0.05, 0, 0.125, 0.365, cover))
      break
    }
    case 'vase':
      parts.push(lathe([[0, 0], [0.32, 0], [0.47, 0.17], [0.48, 0.45], [0.34, 0.73], [0.21, 0.94], [0.21, 1], [0.16, 1], [0.17, 0.88]], 0, 0, 0, tone ? tinted(m.ceramic, tone) : m.ceramic, 20))
      break
    case 'bowl':
      parts.push(lathe([[0, 0], [0.22, 0], [0.32, 0.1], [0.43, 0.27], [0.5, 0.5], [0.46, 0.5], [0.37, 0.26], [0.26, 0.11], [0, 0.07]], 0, 0, 0, tone ? tinted(m.ceramic, tone) : m.wood, 24))
      break
    case 'board':
      parts.push(rbox(1, 0.06, 0.7, 0.022, 0, 0.03, 0, m.wood), rbox(0.28, 0.06, 0.25, 0.02, 0.57, 0.03, 0, m.wood))
      break
    case 'kettle': {
      const enamel = tinted(m.ceramic, tone ?? '#e2dbcd')
      parts.push(lathe([[0, 0], [0.42, 0], [0.48, 0.1], [0.38, 0.74], [0.27, 0.79], [0.12, 0.81], [0.12, 0.86], [0, 0.86]], 0, 0, 0, enamel, 24))
      parts.push(cyl(new THREE.Vector3(-0.35, 0.35, 0), new THREE.Vector3(-0.66, 0.7, 0), 0.12, 0.076, enamel))
      parts.push(tube([new THREE.Vector3(0.3, 0.69, 0), new THREE.Vector3(0.55, 0.68, 0), new THREE.Vector3(0.59, 0.44, 0), new THREE.Vector3(0.37, 0.29, 0)], 0.055, m.blackMetal, 12))
      break
    }
    case 'lemon':
      parts.push(lathe([[0, 0], [0.13, 0.03], [0.32, 0.11], [0.43, 0.3], [0.44, 0.48], [0.36, 0.66], [0.15, 0.76], [0, 0.8]], 0, 0, 0, tinted(m.ceramic, tone ?? '#e0ad27'), 16))
      break
    case 'plant':
      parts.push(lathe([[0, 0], [0.26, 0], [0.36, 0.35], [0, 0.35]], 0, 0, 0, m.ceramic, 16))
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4
        const leaf = new THREE.SphereGeometry(1, 8, 6).scale(0.12, 0.26, 0.045).rotateZ(0.65).rotateY(a)
        leaf.translate(-0.15 * Math.cos(a), 0.65 + 0.09 * Math.sin(i), 0.15 * Math.sin(a))
        parts.push({ geo: leaf, mat: m.leaf })
      }
      break
    case 'basket':
      parts.push(lathe([[0, 0], [0.33, 0], [0.43, 0.13], [0.5, 0.35], [0.5, 0.39], [0.45, 0.39], [0.39, 0.13], [0.31, 0.05], [0, 0.05]],
        0, 0, 0, tinted(m.rug, '#9d8266'), 18))
      break
    case 'tray': {
      const rim = tinted(m.woodDark, '#554134')
      parts.push(rbox(1, 0.045, 0.76, 0.012, 0, 0.0225, 0, rim))
      for (const s of [-1, 1]) {
        parts.push(box(0.94, 0.042, 0.025, 0, 0.065, s * 0.363, rim), box(0.025, 0.042, 0.75, s * 0.486, 0.065, 0, rim))
      }
      break
    }
    case 'towels': {
      for (let i = 0; i < 3; i++) {
        parts.push(rbox(0.83 - i * 0.045, 0.16, 0.59 - i * 0.035, 0.045, -0.03 + i * 0.035, 0.08 + i * 0.16, 0, i === 1 ? m.fabricAccent : m.linen))
      }
      break
    }
  }
  return mergeByMaterial(parts, prop)
}
