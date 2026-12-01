import * as THREE from 'three'
import { type FurnMats, type Params, type Part, bool, box, cyl, lathe, mergeByMaterial, metreUV, num, rbox, tinted, tube } from '../kit'
import { clothShell } from '../cloth'
import { drawer, sinkBowl, stoneTop } from './fittings'

// Bathroom furniture: wall-hung vanity, rimless toilet, soaking tub, walk-in shower.
// Origin = footprint centre on the floor, item faces +Z, wall side is -Z where relevant.

/** vanity drawer fronts: vertical spans [bottom, top], two stacked per sink bay */
const VANITY_FRONTS: Array<[number, number]> = [[0.398, 0.606], [0.612, 0.824]]

/** closed tub profile: outer wall up, thin rounded rim over, inner wall down to the basin floor */
const TUB_PROFILE: [number, number][] = [
  [0, 0], [0.3, 0], [0.355, 0.012], [0.385, 0.16], [0.398, 0.34],
  [0.4, 0.5], [0.4, 0.552], [0.396, 0.572], [0.382, 0.58], [0.362, 0.572],
  [0.352, 0.545], [0.345, 0.42], [0.318, 0.22], [0.235, 0.145], [0.12, 0.125], [0, 0.122],
]

/** Compact wall mirror for vanities set under a window. The mount origin is its lower back edge. */
export function makeMirror(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'w', 0.45), h = num(p, 'h', 0.65)
  return mergeByMaterial([
    rbox(w, h, 0.024, 0.007, 0, h / 2, 0.012, m.brass),
    rbox(w - 0.025, h - 0.025, 0.005, 0.002, 0, h / 2, 0.024, m.mirror),
  ], 'wall mirror')
}

/** Floating wall-hung vanity: cabinet + undermount basins + wall faucets + mirrors + sconces. */
export function makeVanity(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 1.2)
  const depth = num(p, 'depth', 0.52)
  const n = num(p, 'sinks', 1) >= 2 ? 2 : 1
  const parts: Part[] = []

  const style = p.style
  const timber = style === 'oak' || style === 'vessel' || style === 'credenza'
  const vessel = style === 'vessel' || style === 'plaster'
  const casework = style === 'credenza' ? m.woodDark : timber ? m.wood
    : style === 'shaker' ? m.plaster ?? m.linen : style === 'plaster' ? m.counter : m.cabinet
  const fixture = p.fixture === 'black' ? m.blackMetal : p.fixture === 'nickel' ? m.chrome : m.brass
  const yBot = style === 'credenza' ? 0.19 : style === 'shaker' ? 0.06 : vessel ? 0.49 : 0.38
  const yCab = 0.83 // top of cabinet sides
  const ct = 0.03 // counter thickness
  const yTop = yCab + ct
  const cabBack = -depth / 2
  const cabD = depth - 0.05 // cabinet depth (counter overhangs the front)
  const cabFront = cabBack + cabD
  const cabCz = cabBack + cabD / 2

  // carcass: bottom, sides, back
  parts.push(box(len, 0.018, cabD, 0, yBot + 0.009, cabCz, casework))
  const sideH = yCab - 0.001 - yBot
  const sideY = (yBot + yCab - 0.001) / 2
  for (const s of [-1, 1]) parts.push(box(0.018, sideH, cabD, s * (len / 2 - 0.009), sideY, cabCz, casework))
  parts.push(box(len - 0.036, sideH, 0.01, 0, sideY, cabBack + 0.005, casework))
  if (style === 'credenza' || style === 'shaker') {
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      parts.push(cyl(new THREE.Vector3(x * (len / 2 - 0.056), yBot + 0.005, cabCz + z * (cabD / 2 - 0.047)),
        new THREE.Vector3(x * (len / 2 - 0.04), 0, cabCz + z * (cabD / 2 - 0.03)), 0.025, 0.014, casework, 12))
    }
  }

  const bw = len / n
  const zf = cabFront + 0.002
  const centers = Array.from({ length: n }, (_, i) => -len / 2 + bw * (i + 0.5))
  for (const cx of centers) {
    if (style === 'plaster') {
      parts.push(rbox(bw - 0.006, sideH, 0.07, 0.032, cx, sideY, zf - 0.032, m.counter))
    } else if (style === 'shaker' || style === 'credenza') {
      parts.push(rbox(bw - 0.012, sideH - 0.014, 0.021, 0.004, cx, sideY, zf, casework))
      const fieldW = bw - 0.084, fieldH = sideH - 0.086
      parts.push(rbox(fieldW, fieldH, 0.005, 0.002, cx, sideY, zf + 0.013, casework))
      for (const y of [-1, 1]) parts.push(rbox(fieldW + 0.01, 0.035, 0.012, 0.003, cx, sideY + y * fieldH / 2, zf + 0.016, casework))
      for (const x of [-1, 1]) parts.push(rbox(0.032, fieldH + 0.034, 0.012, 0.003, cx + x * fieldW / 2, sideY, zf + 0.016, casework))
      if (style === 'shaker') {
        for (let x = cx - fieldW / 2 + 0.032; x < cx + fieldW / 2 - 0.02; x += 0.031) {
          parts.push(rbox(0.025, fieldH - 0.023, 0.006, 0.002, x, sideY, zf + 0.016, casework))
        }
      }
      parts.push(rbox(0.087, 0.01, 0.022, 0.004, cx, yCab - 0.079, zf + 0.023, fixture))
    } else if (style === 'oak' || style === 'vessel') {
      const slide = style === 'oak' ? 0.57 : 0.39
      const split = yBot + sideH * slide
      parts.push(rbox(bw - 0.005, split - yBot - 0.007, 0.02, 0.004, cx, (split + yBot) / 2, zf, casework))
      parts.push(rbox(bw - 0.005, yCab - split - 0.007, 0.02, 0.004, cx, (yCab + split) / 2, zf, casework))
    } else {
      for (const [yb, yt] of VANITY_FRONTS) {
        drawer(parts, bw - 0.006, yb, yt, cx, zf, casework, fixture, m.blackMetal)
      }
    }
  }

  const hd = Math.min(0.32, depth - 0.10)
  const hzc = depth / 2 - 0.05 - hd / 2
  const openings = centers.map(x => ({ x, z: hzc, width: Math.min(0.46, bw - 0.13), depth: hd, radius: 0.065 }))
  parts.push(stoneTop({ x: 0, z: 0, width: len, depth, radius: style === 'plaster' ? 0.063 : 0.008 }, yTop, ct, vessel ? [] : openings, m.counter))
  for (const opening of openings) {
    if (vessel) {
      const bowl = Math.min(depth * 0.40, bw * 0.32)
      parts.push(lathe([[0, 0], [bowl * 0.58, 0], [bowl * 0.69, 0.016], [bowl * 0.98, 0.09],
        [bowl, 0.112], [bowl * 0.90, 0.112], [bowl * 0.84, 0.077], [bowl * 0.56, 0.03], [0, 0.026]],
      opening.x, yTop, hzc, style === 'plaster' ? m.counter : m.porcelain, 36))
      parts.push(cyl(new THREE.Vector3(opening.x, yTop + 0.025, hzc), new THREE.Vector3(opening.x, yTop + 0.029, hzc), 0.023, 0.023, fixture, 16))
    } else parts.push(...sinkBowl(opening, yCab, 0.139, m.porcelain, m.stainless, m.blackMetal))
  }
  if (p.upstand === 'stone') parts.push(rbox(len, 0.10, 0.024, 0.005, 0, yTop + 0.05, cabBack + 0.011, m.counter))
  else parts.push(box(len, 0.25, 0.014, 0, yTop + 0.125, cabBack + 0.007, m.tile))

  // Stoneware pump on the back ledge, clear of the basin and mixer.
  const soapX = -len / 2 + 0.075, soapZ = cabBack + 0.056
  const soap = tinted(m.ceramic, '#63594c')
  parts.push(lathe([[0, 0], [0.027, 0], [0.031, 0.008], [0.031, 0.084], [0.025, 0.096], [0.013, 0.099], [0, 0.099]],
    soapX, yTop, soapZ, soap, 18))
  parts.push(cyl(new THREE.Vector3(soapX, yTop + 0.097, soapZ), new THREE.Vector3(soapX, yTop + 0.106, soapZ), 0.014, 0.014, m.brass, 12))
  parts.push(cyl(new THREE.Vector3(soapX, yTop + 0.106, soapZ), new THREE.Vector3(soapX, yTop + 0.119, soapZ), 0.005, 0.005, m.brass, 10))
  parts.push(rbox(0.013, 0.007, 0.035, 0.002, soapX, yTop + 0.119, soapZ + 0.012, m.brass))

  // wall-mounted faucets above the backsplash, one lever each
  for (let i = 0; i < n; i++) {
    const cx = centers[i]
    parts.push(cyl(new THREE.Vector3(cx, 1.26, cabBack + 0.009), new THREE.Vector3(cx, 1.26, cabBack + 0.023), 0.032, 0.032, fixture, 18))
    parts.push(tube([
      new THREE.Vector3(cx, 1.26, cabBack - 0.012),
      new THREE.Vector3(cx, 1.27, cabBack + 0.2),
      new THREE.Vector3(cx, 1.25, hzc + 0.02),
      new THREE.Vector3(cx, 1.2, hzc + 0.03),
    ], 0.012, fixture, 18))
    parts.push(cyl(new THREE.Vector3(cx, 1.195, hzc + 0.03), new THREE.Vector3(cx, 1.205, hzc + 0.03), 0.01, 0.012, m.stainless, 12))
    const hx = n === 1 ? cx + 0.17 : cx + (i === 0 ? -0.17 : 0.17)
    parts.push(cyl(new THREE.Vector3(hx, 1.15, cabBack + 0.003), new THREE.Vector3(hx, 1.15, cabBack + 0.01), 0.018, 0.018, fixture, 14))
    parts.push(cyl(new THREE.Vector3(hx, 1.15, cabBack + 0.008), new THREE.Vector3(hx, 1.22, cabBack + 0.026), 0.007, 0.007, fixture, 10))
    parts.push(cyl(new THREE.Vector3(hx, 1.21, cabBack + 0.026), new THREE.Vector3(hx, 1.228, cabBack + 0.026), 0.011, 0.008, fixture, 10))
  }

  // A slim halo sits behind the polished glass, leaving room for the mixer beneath it.
  if (bool(p, 'mirror', true)) {
    const mw = Math.min(0.6, bw - 0.1), mh = 0.71
    const my = 1.3 + mh / 2
    for (const cx of centers) {
      if (p.mirrorShape === 'round' || p.mirrorShape === 'oval') {
        const listing = bool(p, 'listing', false)
        const fit = (shape: THREE.BufferGeometry) => {
          if (p.mirrorShape === 'oval') shape.scale(0.91, 1.42, 1)
          shape.translate(cx, my, cabBack)
          return metreUV(shape)
        }
        const disc = (radius: number, z: number, mat: THREE.Material) => {
          const shape = new THREE.CircleGeometry(radius, listing ? 96 : 40).translate(0, 0, z)
          parts.push({ geo: fit(shape), mat })
        }
        if (listing) {
          const outer = mw * 0.51, inner = mw * 0.48
          const profile = [
            [inner - 0.002, 0.023], [outer - 0.003, 0.023], [outer, 0.026],
            [outer, 0.041], [outer - 0.0015, 0.044], [outer - 0.004, 0.045],
            [inner + 0.001, 0.045], [inner - 0.001, 0.043], [inner - 0.002, 0.039],
            [inner - 0.002, 0.023],
          ].map(([r, z]) => new THREE.Vector2(r, z))
          const frame = fixture.clone()
          if (frame instanceof THREE.MeshStandardMaterial) {
            frame.roughness = Math.max(frame.roughness, 0.78)
            frame.metalness *= 0.28
          }
          parts.push({ geo: fit(new THREE.LatheGeometry(profile, 96).rotateX(Math.PI / 2)), mat: frame })
          disc(inner + 0.0015, 0.043, m.mirror)
        } else {
          disc(mw * 0.53, 0.021, m.glow)
          disc(mw * 0.51, 0.038, fixture)
          disc(mw * 0.48, 0.041, m.mirror)
        }
        continue
      }
      if (p.mirrorShape === 'arch' || p.mirrorShape === 'capsule') {
        const r = mw / 2, oval = p.mirrorShape === 'capsule'
        for (const [inset, z, mat] of [[0, 0.034, fixture], [0.012, 0.041, m.mirror]] as const) {
          const shape = new THREE.Shape()
          const radius = r - inset
          const top = mh / 2 - r
          const bottom = -mh / 2 + (oval ? r : inset)
          shape.moveTo(-radius, bottom).lineTo(-radius, top)
          shape.absarc(0, top, radius, Math.PI, 0, true).lineTo(radius, bottom)
          if (oval) shape.absarc(0, bottom, radius, 0, -Math.PI, true)
          shape.closePath()
          const glass = new THREE.ShapeGeometry(shape, 22)
          glass.translate(cx, my, cabBack + z)
          parts.push({ geo: metreUV(glass), mat })
        }
        continue
      }
      parts.push(rbox(mw + 0.022, mh + 0.022, 0.018, 0.007, cx, my, cabBack + 0.018, m.glow))
      parts.push(rbox(mw + 0.005, mh + 0.005, 0.02, 0.008, cx, my, cabBack + 0.032, fixture))
      parts.push(rbox(mw, mh, 0.012, 0.005, cx, my, cabBack + 0.039, m.mirror))
    }
    const sconceX = n === 1 ? mw / 2 + 0.1 : len / 2 + 0.1
    const z = cabBack + 0.031
    for (const side of [-1, 1]) {
      const x = side * sconceX
      if (typeof p.sconce === 'string' && p.sconce !== 'tube') {
        const shade = p.sconce === 'woven' ? (m.rattan ?? m.wood) : p.sconce === 'paper' ? (m.paper ?? m.lampShade) : m.lampShade
        const mount = p.sconce === 'paper' ? m.blackMetal : fixture
        const y = 1.63
        parts.push(box(0.052, 0.082, 0.025, x, y, z - 0.024, mount))
        parts.push(cyl(new THREE.Vector3(x, y - 0.035, z), new THREE.Vector3(x, y - 0.035, z + 0.046), 0.009, 0.009, mount, 10))
        const profile: [number, number][] = p.sconce === 'globe'
          ? [[0, 0], [0.025, 0.006], [0.044, 0.021], [0.051, 0.05], [0.044, 0.079], [0.025, 0.094], [0, 0.1]]
          : [[0.03, 0], [0.038, 0.006], [0.039, 0.143], [0.034, 0.15], [0.029, 0.15], [0.029, 0]]
        parts.push(lathe(profile, x, y - 0.048, z + 0.048,
          p.sconce === 'alabaster' ? tinted(m.lampShade, '#f0ddbe') : shade, 22))
        continue
      }
      parts.push(box(0.023, 0.24, 0.023, x, 1.62, cabBack + 0.014, fixture))
      parts.push(cyl(new THREE.Vector3(x, 1.5, z), new THREE.Vector3(x, 1.74, z), 0.014, 0.014, m.glow, 12))
      for (const y of [1.5, 1.74]) {
        parts.push(cyl(new THREE.Vector3(x, y - 0.008, z), new THREE.Vector3(x, y + 0.008, z), 0.021, 0.021, fixture, 14))
      }
    }
  }

  const vanity = mergeByMaterial(parts, 'vanity')
  vanity.userData.wallHung = style !== 'credenza' && style !== 'shaker'
  return vanity
}

/** Modern one-piece rimless toilet: tank at -Z, bowl, closed soft seat + lid, chrome flush button. */
export function makeToilet(p: Params, m: FurnMats): THREE.Group {
  const sh = num(p, 'seatH', 0.42)
  const k = sh / 0.42
  const parts: Part[] = []
  const zC = 0.06 // bowl centre offset (tank sits behind at -Z)
  const sZ = 1.35 // depth stretch of the elliptical bowl
  const elliptic = (profile: [number, number][], stretch = sZ, y = 0, segments = 48): Part => {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), segments)
    g.scale(1, 1, stretch)
    g.translate(0, y, zC)
    return { geo: metreUV(g), mat: m.porcelain }
  }
  // bowl outer shell (pedestal flaring into the bowl) + recessed rimless channel floor
  parts.push(elliptic([
    [0.115, 0.01], [0.128, 0.027], [0.135, 0.15 * k], [0.155, 0.25 * k], [0.177, 0.335 * k], [0.184, 0.4 * k], [0.185, sh],
  ]))
  parts.push(elliptic([[0, 0.833 * sh], [0.1, 0.893 * sh], [0.15, 0.952 * sh], [0.184, sh]]))
  parts.push(elliptic([[0, 0], [0.108, 0], [0.117, 0.004], [0.12, 0.012], [0.115, 0.02], [0, 0.02]], 1.5, 0, 24))
  // tank against the wall + one-piece bridge shroud, flush button on the tank top
  parts.push(rbox(0.37, 0.5, 0.17, 0.023, 0, 0.49, -0.265, m.porcelain))
  parts.push(rbox(0.22, 0.2, 0.18, 0.02, 0, 0.36, -0.1, m.porcelain))
  parts.push(rbox(0.1, 0.009, 0.045, 0.003, 0, 0.7455, -0.265, m.stainless))
  parts.push(box(0.002, 0.001, 0.032, 0.016, 0.7504, -0.265, m.blackMetal))
  // seat ring resting on the rim + soft-closed lid + hinges reaching back to the tank
  const seat = new THREE.TorusGeometry(0.172, 0.013, 8, 36)
  seat.rotateX(Math.PI / 2)
  seat.scale(1, 1, sZ)
  seat.translate(0, sh + 0.014, zC)
  parts.push({ geo: metreUV(seat), mat: m.porcelain })
  parts.push(elliptic([
    [0, 0.028], [0.166, 0.028], [0.181, 0.031], [0.1875, 0.04],
    [0.185, 0.049], [0.173, 0.057], [0.134, 0.06], [0, 0.061],
  ], 1.34, sh, 40))
  for (const s of [-1, 1]) parts.push(box(0.05, 0.018, 0.06, s * 0.09, sh + 0.03, -0.185, m.chrome))

  return mergeByMaterial(parts, 'toilet')
}

/** Freestanding oval soaking tub with a real wall thickness + floor-mounted brass tub filler at +X. */
export function makeTub(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 1.7)
  const wid = num(p, 'wid', 0.8)
  const rimH = num(p, 'rimH', 0.58)
  const parts: Part[] = []
  const shell = new THREE.LatheGeometry(TUB_PROFILE.map(([r, h]) => new THREE.Vector2(r, h)), 64)
  shell.scale(len / 2 / 0.4, rimH / 0.58, wid / 2 / 0.4)
  // Stretch the oval toward a soft rectangle without changing the floor envelope.
  const pos = shell.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (len / 2), z = pos.getZ(i) / (wid / 2)
    const r = Math.hypot(x, z)
    if (r < 1e-6) continue
    pos.setX(i, len / 2 * r * Math.sign(x) * (Math.abs(x) / r) ** 0.85)
    pos.setZ(i, wid / 2 * r * Math.sign(z) * (Math.abs(z) / r) ** 0.85)
  }
  shell.computeVertexNormals()
  parts.push({ geo: metreUV(shell), mat: m.porcelain })
  const drainY = rimH * (0.122 / 0.58)
  parts.push(cyl(new THREE.Vector3(0, drainY, 0), new THREE.Vector3(0, drainY + 0.004, 0), 0.036, 0.035, m.stainless, 20))
  parts.push(cyl(new THREE.Vector3(0, drainY + 0.004, 0), new THREE.Vector3(0, drainY + 0.0046, 0), 0.021, 0.021, m.blackMetal, 16))

  // floor-mounted tub filler at the +X end + cross lever handle
  const fx = len / 2 + 0.03
  parts.push(cyl(new THREE.Vector3(fx, 0, 0), new THREE.Vector3(fx, 0.03, 0), 0.07, 0.055, m.brass, 24))
  parts.push(cyl(new THREE.Vector3(fx, 0.02, 0), new THREE.Vector3(fx, 0.92, 0), 0.024, 0.024, m.brass, 14))
  parts.push(tube([
    new THREE.Vector3(fx, 0.9, 0), new THREE.Vector3(fx, 1.02, 0), new THREE.Vector3(fx - 0.1, 1.06, 0),
    new THREE.Vector3(fx - 0.18, 1.01, 0), new THREE.Vector3(fx - 0.22, 0.9, 0),
  ], 0.02, m.brass, 32))
  parts.push(cyl(new THREE.Vector3(fx, 0.86, -0.06), new THREE.Vector3(fx, 0.86, 0.06), 0.009, 0.009, m.brass, 10))

  return mergeByMaterial(parts, 'tub')
}

/** Walk-in corner shower (walls at -X and -Z): tray, linear drain, fixed glass, rain head, valve. */
export function makeShower(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'w', 1.2)
  const d = num(p, 'd', 0.9)
  const parts: Part[] = []
  const fixture = p.fixture === 'black' ? m.blackMetal : p.fixture === 'nickel' ? m.chrome : m.brass
  const back = -d / 2
  const left = -w / 2

  // Low-profile stone tray with a recessed linear drain and individual grate slots.
  const drainW = Math.min(0.74, w - 0.22), drainZ = back + 0.14
  const drain = { x: 0, z: drainZ, width: drainW, depth: 0.046, radius: 0.005 }
  parts.push(stoneTop({ x: 0, z: 0, width: w, depth: d, radius: 0.006 }, 0.03, 0.03, [drain], m.tile))
  parts.push(box(drainW, 0.008, 0.046, 0, 0.01, drainZ, m.blackMetal))
  for (const side of [-1, 1]) parts.push(box(drainW - 0.005, 0.006, 0.004, 0, 0.025, drainZ + side * 0.019, m.stainless))
  const slots = Math.max(1, Math.round(drainW / 0.015))
  for (let i = 0; i < slots; i++) {
    const pitch = drainW / slots
    parts.push(box(pitch * 0.66, 0.006, 0.034, (i + 0.5) * pitch - drainW / 2, 0.025, drainZ, m.stainless))
  }

  // Exposed polished edge with two low clamps and one wall brace.
  const gw = Math.min(0.9, w - 0.28)
  const gx0 = left + 0.01, gx1 = gx0 + gw
  const gz = d / 2 - 0.005
  // One optical surface keeps the thin-glass shader from reflecting the same room twice.
  const pane = new THREE.PlaneGeometry(gw, 2.015).translate((gx0 + gx1) / 2, 1.0435, gz)
  parts.push({ geo: metreUV(pane), mat: m.glass })
  const edge = tinted(m.stainless, '#9eb1ad')
  parts.push(box(0.001, 2.003, 0.009, gx1, 1.046, gz, edge))
  parts.push(box(gw, 0.001, 0.009, (gx0 + gx1) / 2, 2.051, gz, edge))
  for (const x of [gx0 + 0.065, gx1 - 0.07]) parts.push(rbox(0.046, 0.033, 0.02, 0.003, x, 0.047, gz, fixture))
  parts.push(rbox(0.03, 0.044, 0.02, 0.003, left + 0.017, 1.7, gz, fixture))
  parts.push(box(gx1 - left - 0.058, 0.012, 0.012, (left + gx1 - 0.058) / 2, 2.055, gz, fixture))

  // wall-mounted rain head on the -Z wall at 2.1
  const flange = back + num(p, 'wallFlange', 0)
  const flangeRadius = p.wallFlange ? 0.038 : 0.03
  const riser = num(p, 'riser', 0)
  const mountY = 2.1 + riser
  parts.push(cyl(new THREE.Vector3(0, mountY, flange + 0.004), new THREE.Vector3(0, mountY, flange + 0.012), flangeRadius, flangeRadius, fixture, 16))
  parts.push(cyl(new THREE.Vector3(0, mountY, back), new THREE.Vector3(0, mountY, back + 0.29), 0.014, 0.012, fixture, 12))
  parts.push(cyl(new THREE.Vector3(0, mountY, back + 0.27), new THREE.Vector3(0, mountY - 0.015, back + 0.33), 0.014, 0.014, fixture, 10))
  if (riser) parts.push(cyl(new THREE.Vector3(0, mountY - 0.015, back + 0.33), new THREE.Vector3(0, 2.085, back + 0.33), 0.014, 0.014, fixture, 10))
  parts.push(cyl(new THREE.Vector3(0, 2.09, back + 0.34), new THREE.Vector3(0, 2.065, back + 0.34), 0.125, 0.125, fixture, 28))

  // Dark nozzle face inset into the brushed rain head.
  parts.push(cyl(new THREE.Vector3(0, 2.063, back + 0.34), new THREE.Vector3(0, 2.068, back + 0.34), 0.113, 0.113, m.blackMetal, 28))
  for (const [count, radius] of [[6, 0.038], [12, 0.085]]) {
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count, x = radius * Math.cos(a), z = back + 0.34 + radius * Math.sin(a)
      parts.push(box(0.006, 0.0025, 0.006, x, 2.062, z, m.stainless))
    }
  }

  // Valve trim plate and a short lever.
  const vx = left + 0.32
  parts.push(rbox(0.121, 0.198, 0.012, 0.004, vx, 1.1, back + 0.006, fixture))
  parts.push(cyl(new THREE.Vector3(vx, 1.1, back + 0.008), new THREE.Vector3(vx, 1.1, back + 0.045), 0.02, 0.02, m.chrome, 12))
  parts.push(rbox(0.012, 0.057, 0.015, 0.003, vx, 1.078, back + 0.05, m.stainless))

  if (p.stool) parts.push(...showerStool(m, -w * 0.23, -d * 0.08))
  const shower = mergeByMaterial(parts, 'shower')
  const screen = shower.children.find(child => (child as THREE.Mesh).material === m.glass) as THREE.Mesh
  screen.castShadow = false
  return shower
}

export function makeTowelRail(p: Params, m: FurnMats): THREE.Group {
  const metal = p.finish === 'black' ? m.blackMetal : p.finish === 'nickel' ? m.chrome : m.brass
  const cloth = tinted(m.linen, typeof p.tone === 'string' ? p.tone : '#b2997b')
  const parts: Part[] = [cyl(new THREE.Vector3(-0.22, 0, 0.071), new THREE.Vector3(0.22, 0, 0.071), 0.009, 0.009, metal, 10)]
  for (const x of [-0.185, 0.185]) {
    parts.push(cyl(new THREE.Vector3(x, 0, 0.005), new THREE.Vector3(x, 0, 0.075), 0.013, 0.008, metal, 10))
  }
  const folded = clothShell(20, 20, (u, v) => {
    const turn = Math.max(0, 1 - Math.abs(v - 0.5) * 6)
    const side = (v - 0.5) * 2
    const fold = Math.cos(u * 18 + v * 2) * 0.010 * (1 - turn)
    return [(u - 0.5) * 0.30, 0.013 - (side > 0 ? 0.34 : 0.22) * Math.abs(side) ** 1.1, 0.071 + side * 0.019 + fold]
  }, 0.006)
  parts.push({ geo: metreUV(folded), mat: cloth })
  folded.dispose()
  return mergeByMaterial(parts, 'towel rail')
}

function showerStool(m: FurnMats, cx: number, cz: number): Part[] {
  const parts: Part[] = []
  for (const x of [-0.083, 0, 0.083]) parts.push(rbox(0.078, 0.025, 0.205, 0.012, cx + x, 0.37, cz, m.wood))
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    parts.push(cyl(new THREE.Vector3(cx + x * 0.087, 0.37, cz + z * 0.068), new THREE.Vector3(cx + x * 0.108, 0.03, cz + z * 0.082),
      0.014, 0.011, m.wood, 10))
  }
  return parts
}
