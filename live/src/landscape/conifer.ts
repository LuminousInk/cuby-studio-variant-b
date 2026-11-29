import * as THREE from 'three'
import { mulberry } from '../builder/geo'
import { assetTexture, pbr } from '../engine/materials'
import { addFoliageWind, addLeafCoverage, addLeafTransmission } from './coastal'

// Procedural conifers built from whorls of photoscanned branch-spray cards (fir twig sprays from Poly Haven's
// fir_tree_01, composited into a branch texture offline). A 12 m tree is ~700 triangles yet reads as a full,
// layered crown, so a whole forest is a few instanced draws.

export type ConiferKind = 'fir' | 'spruce' | 'pine'

export interface ConiferGeometry { trunk: THREE.BufferGeometry; foliage: THREE.BufferGeometry; height: number }

/** `detail` < 1 gives the far-forest variant: fewer, larger whorls (same silhouette, fewer cards); below 0.75 also no inner fill */
export function coniferGeometry(seed: number, kind: ConiferKind, H = 12, detail = 1): ConiferGeometry {
  const rnd = mulberry(seed * 9973 + 17)
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], col: number[] = []
  const idx: number[] = []
  const up = new THREE.Vector3(0, 1, 0)
  const h0 = kind === 'pine' ? H * (0.42 + rnd() * 0.1) : H * (0.04 + rnd() * 0.05)
  const crownR = kind === 'pine' ? H * 0.2 : kind === 'spruce' ? H * 0.19 : H * 0.23
  const step = ((kind === 'pine' ? 0.55 : 0.36) * (H / 12) * (0.9 + rnd() * 0.2)) / detail

  const card = (base: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, len: number, wid: number, droop: number, shade: number, flatNormal: THREE.Vector3) => {
    // 3 stations along the branch: base, middle, tip; the tip droops (quadratic)
    const b0 = pos.length / 3
    for (let i = 0; i <= 2; i++) {
      const t = i / 2
      const c = base.clone().addScaledVector(dir, len * t).add(new THREE.Vector3(0, -droop * len * t * t, 0))
      const w = wid * (i === 0 ? 0.55 : 1) * 0.5
      const outward = new THREE.Vector3(dir.x, 0, dir.z).normalize()
      const n = flatNormal.clone().multiplyScalar(0.35).add(outward.multiplyScalar(0.65)).add(up.clone().multiplyScalar(0.35)).normalize()
      for (const sgn of [-1, 1]) {
        const p = c.clone().addScaledVector(side, w * sgn)
        pos.push(p.x, p.y, p.z)
        nrm.push(n.x, n.y, n.z)
        uv.push(t, sgn < 0 ? 0 : 1)
        const k = shade * (0.85 + t * 0.2)
        col.push(k, k, k)
      }
    }
    for (let i = 0; i < 2; i++) {
      const a = b0 + i * 2
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2)
    }
  }

  let h = h0, wi = 0
  while (h < H - 0.35) {
    const t = (h - h0) / (H - h0)
    const len = crownR * Math.pow(1 - t, kind === 'pine' ? 0.7 : 0.95) + 0.3 + rnd() * 0.25
    const n = (kind === 'pine' ? 4 : 5) + Math.floor(rnd() * 3)
    const off = rnd() * Math.PI * 2
    const shade = 0.62 + 0.38 * t + (rnd() - 0.5) * 0.08 // lower/inner crown is darker
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.45
      const tilt = kind === 'pine' ? 0.05 + rnd() * 0.12 : -0.05 - (1 - t) * 0.18 - rnd() * 0.08
      const dir = new THREE.Vector3(Math.cos(a), tilt, Math.sin(a)).normalize()
      const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a))
      const base = new THREE.Vector3(Math.cos(a) * 0.05, h + (rnd() - 0.5) * step * 0.3, Math.sin(a) * 0.05)
      const wid = len * (0.62 + rnd() * 0.12)
      const droop = kind === 'pine' ? 0.06 : 0.16 + (1 - t) * 0.18
      // flat card (seen from above / below) and a crossed vertical card (seen from the side)
      const flatN = new THREE.Vector3().crossVectors(side, dir).normalize()
      if (flatN.y < 0) flatN.negate()
      card(base, dir, side, len, wid, droop, shade, flatN)
      const vside = flatN.clone().multiplyScalar(0.8).add(side.clone().multiplyScalar(0.2)).normalize()
      card(base, dir, vside, len * 0.92, wid * 0.8, droop, shade * 0.95, side)
      // inner fill: a short, darker spray halfway out so the crown does not read as see-through
      if (detail >= 0.75 && (kind !== 'pine' || rnd() < 0.6)) {
        const ia = a + Math.PI / n
        const idir = new THREE.Vector3(Math.cos(ia), tilt * 0.5, Math.sin(ia)).normalize()
        const iside = new THREE.Vector3(-Math.sin(ia), 0, Math.cos(ia))
        const iflat = new THREE.Vector3().crossVectors(iside, idir).normalize()
        if (iflat.y < 0) iflat.negate()
        card(base.clone().add(new THREE.Vector3(0, step * 0.4, 0)), idir, iside, len * 0.55, wid * 0.9, droop * 0.6, shade * 0.72, iflat)
      }
    }
    h += step * (0.85 + rnd() * 0.3)
    wi++
  }
  // leader: three upright cards at the top
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + rnd() * 0.3
    const dir = new THREE.Vector3(Math.cos(a) * 0.12, 1, Math.sin(a) * 0.12).normalize()
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a))
    card(new THREE.Vector3(0, H - 1.2, 0), dir, side, 1.6, 0.7, 0, 1.05, side)
  }
  void wi
  const foliage = new THREE.BufferGeometry()
  foliage.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  foliage.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  foliage.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  foliage.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  const flex = Float32Array.from({ length: pos.length / 3 }, (_, i) => H * Math.max(0, pos[i * 3 + 1] / H) ** 2)
  foliage.setAttribute('foliageFlex', new THREE.BufferAttribute(flex, 1))
  foliage.setIndex(idx)
  foliage.computeBoundingSphere()
  // trunk: tapered, metre-scaled UVs for the bark texture
  // the trunk stops inside the crown; the leader sprays form the tip (a bare pole above the crown reads as fake)
  const TH = H * 0.86
  const trunk = new THREE.CylinderGeometry(0.012, H * 0.022 + 0.05, TH, 9, 6, true)
  trunk.translate(0, TH / 2, 0)
  const tp = trunk.getAttribute('position'), tu = trunk.getAttribute('uv')
  for (let i = 0; i < tp.count; i++) tu.setXY(i, tu.getX(i) * 0.6, tp.getY(i) * 0.9)
  return { trunk, foliage, height: H }
}

const matCache = new Map<string, { foliage: THREE.MeshStandardMaterial; bark: THREE.MeshStandardMaterial }>()

export function coniferMaterials(kind: ConiferKind, multisample = false): { foliage: THREE.MeshStandardMaterial; bark: THREE.MeshStandardMaterial } {
  const key = `${kind}:${multisample}`
  let m = matCache.get(key)
  if (!m) {
    const tex = assetTexture(`tex/foliage/${kind === 'fir' ? 'fir' : 'spruce'}_branch.webp`)
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
    tex.anisotropy = 4
    const foliage = new THREE.MeshStandardMaterial({
      map: tex, alphaTest: 0.48, alphaToCoverage: multisample, alphaHash: !multisample,
      side: THREE.DoubleSide, roughness: 0.88, vertexColors: true, color: kind === 'pine' ? '#d8e6b8' : '#ffffff',
    })
    // light both faces of a card like the front (canopy normals are authored, not geometric)
    foliage.onBeforeCompile = (sh) => {
      addFoliageWind(sh, 0.009)
      addLeafCoverage(sh)
      addLeafTransmission(sh)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n normal *= faceDirection;')
    }
    foliage.customProgramCacheKey = () => 'conifer-foliage'
    const bark = pbr('bark', { color: '#8f8276', tile: 1.0, roughness: 1 })
    m = { foliage, bark }
    matCache.set(key, m)
  }
  return m
}

/** natural heights (m) for the species keys used in home specs */
export const CONIFER_SPECIES: Record<string, { kind: ConiferKind; height: number }> = {
  fir_big: { kind: 'fir', height: 16 }, fir_big_lo: { kind: 'fir', height: 16 },
  pine_big: { kind: 'pine', height: 15 }, pine_big_lo: { kind: 'pine', height: 15 },
  fir_medium: { kind: 'spruce', height: 7.5 }, fir_young: { kind: 'fir', height: 3.6 },
}
