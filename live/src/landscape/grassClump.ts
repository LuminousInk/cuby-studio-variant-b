import * as THREE from 'three'
import { mulberry } from '../builder/geo'

// Ornamental grass clump (feather-reed / fountain grass) with sandy plumes, as one geometry with
// vertex colours: green-gold blades arching out, upright stems with fluffy plume heads.

export function makeGrassClump(seed: number, opts: { blades?: number; plumes?: number; height?: number } = {}): THREE.BufferGeometry {
  const rnd = mulberry(seed * 7919 + 13)
  const nBlades = opts.blades ?? 110
  const nPlumes = opts.plumes ?? 26
  const H = opts.height ?? 0.85
  const pos: number[] = [], col: number[] = [], nrm: number[] = []
  const idx: number[] = []
  const cBase = new THREE.Color('#2f3a1c'), cMid = new THREE.Color('#66743a'), cTip = new THREE.Color('#ab9a62')
  const cStem = new THREE.Color('#8a7a4e'), cPlume = new THREE.Color('#b59f72'), cPlumeTip = new THREE.Color('#cdb98c')
  const tmp = new THREE.Color()

  const ribbon = (pts: THREE.Vector3[], widths: number[], colors: THREE.Color[], side: THREE.Vector3) => {
    const base = pos.length / 3
    for (let i = 0; i < pts.length; i++) {
      const w = widths[i] / 2
      const p = pts[i]
      const t = i < pts.length - 1 ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1])
      const n = new THREE.Vector3().crossVectors(side, t).normalize()
      if (n.y < 0) n.negate()
      pos.push(p.x - side.x * w, p.y - side.y * w, p.z - side.z * w, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w)
      nrm.push(n.x, n.y, n.z, n.x, n.y, n.z)
      const c = colors[i]
      col.push(c.r, c.g, c.b, c.r, c.g, c.b)
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = base + i * 2
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2)
    }
  }

  for (let b = 0; b < nBlades; b++) {
    const ang = rnd() * Math.PI * 2
    const r0 = rnd() * 0.07
    const len = H * (0.55 + rnd() * 0.5)
    const lean = 0.25 + rnd() * 0.75 // how far the blade arches outward
    const seg = 6
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang))
    const side = new THREE.Vector3(-dir.z, 0, dir.x)
    const pts: THREE.Vector3[] = [], widths: number[] = [], colors: THREE.Color[] = []
    const dry = rnd()
    for (let i = 0; i <= seg; i++) {
      const t = i / seg
      const h = len * Math.sin(t * Math.PI * 0.5 * (1 - lean * 0.45)) * (1 - lean * 0.25 * t)
      const out = r0 + len * lean * t * t * 0.75
      pts.push(new THREE.Vector3(dir.x * out, h, dir.z * out))
      widths.push(0.011 * (1 - t * 0.85) + 0.002)
      tmp.copy(cBase).lerp(cMid, Math.min(1, t * 1.6)).lerp(cTip, Math.max(0, t - 0.45) * (0.8 + dry * 0.9))
      colors.push(tmp.clone())
    }
    ribbon(pts, widths, colors, side)
  }
  // plumes: upright stems with a fuzzy head made of short crossed ribbons
  for (let p = 0; p < nPlumes; p++) {
    const ang = rnd() * Math.PI * 2
    const r0 = rnd() * 0.06
    const len = H * (1.05 + rnd() * 0.45)
    const tiltA = rnd() * Math.PI * 2, tilt = 0.06 + rnd() * 0.16
    const top = new THREE.Vector3(Math.cos(ang) * r0 + Math.cos(tiltA) * tilt * len, len, Math.sin(ang) * r0 + Math.sin(tiltA) * tilt * len)
    const bottom = new THREE.Vector3(Math.cos(ang) * r0, 0, Math.sin(ang) * r0)
    const dir = top.clone().sub(bottom).normalize()
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize()
    const stem: THREE.Vector3[] = [], sw: number[] = [], sc: THREE.Color[] = []
    for (let i = 0; i <= 4; i++) { const t = i / 4; stem.push(bottom.clone().lerp(top, t * 0.8)); sw.push(0.004); sc.push(cStem) }
    ribbon(stem, sw, sc, side)
    // plume head: 3 crossed tapered ribbons
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI
      const s2 = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
      const head: THREE.Vector3[] = [], hw: number[] = [], hc: THREE.Color[] = []
      for (let i = 0; i <= 5; i++) {
        const t = i / 5
        head.push(bottom.clone().lerp(top, 0.74 + t * 0.26))
        hw.push(0.028 * Math.sin(Math.PI * (0.15 + t * 0.85)) + 0.004)
        hc.push(tmp.copy(cPlume).lerp(cPlumeTip, t).clone())
      }
      ribbon(head, hw, hc, s2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}
