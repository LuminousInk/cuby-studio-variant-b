# dining iter 2 (opencode-go/glm-5.3)

usage: {"input_tokens":146,"output_tokens":37924,"cache_read_input_tokens":3840,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.1680684,"allowance":0.05042052,"tokens":{"input":146,"output":37924,"reasoning":33866,"cache_read":3840,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/dining.ts ===
import * as THREE from 'three'
import {
  type FurnMats,
  type Params,
  type Part,
  bool,
  cushion,
  cyl,
  lathe,
  metreUV,
  mergeByMaterial,
  num,
  rbox,
  str,
  tinted,
} from '../kit'

/** Square tapered leg built from a 4-sided cylinder (flats aligned to x/z), metre UVs. */
function taperedSquareLeg(top: THREE.Vector3, bottom: THREE.Vector3, wTop: number, wBot: number, mat: THREE.Material): Part {
  const dir = new THREE.Vector3().subVectors(top, bottom)
  const len = dir.length()
  const g = new THREE.CylinderGeometry(wTop / Math.SQRT2, wBot / Math.SQRT2, len, 4, 1)
  g.rotateY(Math.PI / 4)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()))
  g.translate((top.x + bottom.x) / 2, (top.y + bottom.y) / 2, (top.z + bottom.z) / 2)
  return { geo: metreUV(g), mat }
}

/**
 * Bent back rail: a horizontal arc of short bevelled boards, concave toward the sitter (+z).
 * Ends sit at x = ±spanX/2, z = zEnd; the rail centre is `sag` further forward.
 */
function curvedRail(spanX: number, y: number, zEnd: number, sag: number, railH: number, railT: number, mat: THREE.Material, segs = 11): Part[] {
  const h = spanX / 2
  const R = (h * h + sag * sag) / (2 * sag)
  const zc = zEnd - (h * h - sag * sag) / (2 * sag)
  const theta = Math.asin(h / R)
  const dA = (2 * theta) / segs
  const parts: Part[] = []
  for (let i = 0; i < segs; i++) {
    const a = -theta + (i + 0.5) * dA
    parts.push(rbox(R * dA * 1.25, railH, railT, 0.004, R * Math.sin(a), y, zc + R * Math.cos(a), mat, a))
  }
  return parts
}

/**
 * Dining table. Params: len (2.2), wid (0.95), h (0.75), legs 'four' | 'trestle' (four),
 * wood 'light' | 'dark' (light). Solid 45 mm top with eased edges; four = splayed square
 * legs set in 80 mm; trestle = two slab legs + stretcher.
 */
export function makeDiningTable(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 2.2)
  const wid = num(p, 'wid', 0.95)
  const h = num(p, 'h', 0.75)
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
  const topT = 0.045
  const parts: Part[] = []
  parts.push(rbox(len, topT, wid, 0.012, 0, h - topT / 2, 0, wood))
  if (str(p, 'legs', 'four') === 'trestle') {
    const slabX = Math.max(0.32, len / 2 - 0.32)
    const slabD = wid - 0.12
    for (const sx of [-1, 1]) {
      // slab top overlaps 6 mm into the tabletop so no coplanar seam
      parts.push(rbox(0.055, h - topT + 0.006, slabD, 0.006, sx * slabX, (h - topT + 0.006) / 2, 0, wood))
    }
    const stLen = 2 * (slabX - 0.0275) + 0.05 // ends buried 25 mm inside each slab
    parts.push(rbox(stLen, 0.07, 0.1, 0.006, 0, 0.16, 0, wood))
  } else {
    const inset = 0.08
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const top = new THREE.Vector3(sx * (len / 2 - inset), h - topT + 0.008, sz * (wid / 2 - inset))
      const bot = new THREE.Vector3(sx * (len / 2 - inset + 0.03), 0, sz * (wid / 2 - inset + 0.03))
      parts.push(taperedSquareLeg(top, bot, 0.062, 0.075, wood))
    }
  }
  return mergeByMaterial(parts, 'diningTable')
}

/**
 * Scandinavian dining chair, faces +z. Params: fabric 'accent' | 'main' (accent),
 * wood 'light' | 'dark' (light). Seat frame ~0.45, padded seat, total ~0.80.
 */
export function makeDiningChair(p: Params, m: FurnMats): THREE.Group {
  const wood = str(p, 'wood', 'light') === 'dark' ? m.woodDark : m.wood
  const seatMat = str(p, 'fabric', 'accent') === 'main' ? m.fabric : m.fabricAccent
  const parts: Part[] = []
  // seat platform (rear posts pass through its back edge)
  parts.push(rbox(0.42, 0.026, 0.44, 0.007, 0, 0.421, -0.01, wood))
  // upholstered pad, front edge at z = +0.17
  parts.push(cushion(0.4, 0.038, 0.365, 0, 0.451, -0.012, seatMat, 0.3))
  for (const sx of [-1, 1]) {
    // tapered round front legs, slightly splayed
    parts.push(cyl(new THREE.Vector3(sx * 0.185, 0.43, 0.155), new THREE.Vector3(sx * 0.205, 0, 0.185), 0.022, 0.017, wood, 12))
    // rear posts lean back and carry the back rails
    parts.push(cyl(new THREE.Vector3(sx * 0.185, 0, -0.2), new THREE.Vector3(sx * 0.185, 0.78, -0.265), 0.024, 0.019, wood, 12))
  }
  // bent crest + mid rails (ends land exactly on the post centre-line at that height)
  parts.push(...curvedRail(0.43, 0.735, -0.2613, 0.022, 0.085, 0.02, wood))
  parts.push(...curvedRail(0.43, 0.6, -0.25, 0.02, 0.07, 0.018, wood))
  return mergeByMaterial(parts, 'diningChair')
}

/**
 * Table + chairs. Params: len, wid, h, legs (table), chairs (6), ends (true: head chairs
 * when chairs >= 6), fabric/wood (chairs). Chairs are tucked so the seat front sits 80 mm
 * under the tabletop edge.
 */
export function makeDiningSet(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 2.2)
  const wid = num(p, 'wid', 0.95)
  const chairs = Math.max(2, Math.round(num(p, 'chairs', 6)))
  const endCount = bool(p, 'ends', true) && chairs >= 6 ? 2 : 0
  const sideTotal = chairs - endCount
  const sideA = Math.ceil(sideTotal / 2)
  const sideB = sideTotal - sideA
  const tuck = 0.09 // seat front (0.17) ends up 80 mm under the edge

  const group = new THREE.Group()
  group.name = 'diningSet'
  group.add(makeDiningTable(p, m))

  const nMax = Math.max(sideA, sideB)
  const spacing = Math.min(0.68, (len - 0.7) / Math.max(1, nMax - 1))
  for (const sz of [-1, 1]) {
    const n = sz < 0 ? sideB : sideA
    for (let i = 0; i < n; i++) {
      const chair = makeDiningChair(p, m)
      chair.position.set((i - (n - 1) / 2) * spacing, 0, sz * (wid / 2 + tuck))
      chair.rotation.y = sz > 0 ? Math.PI : 0
      group.add(chair)
    }
  }
  for (const sx of [-1, 1]) {
    if (endCount === 0) break
    const chair = makeDiningChair(p, m)
    chair.position.set(sx * (len / 2 + tuck), 0, 0)
    chair.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2
    group.add(chair)
  }
  return group
}

/**
 * Pendant light. ORIGIN IS THE CEILING (y = 0 at ceiling, everything hangs at negative y).
 * Params: style 'dome' | 'globe' | 'cone' (dome), dia (0.40), drop (0.9) — shade top at
 * y = -drop. Brass canopy + 3 mm black cord; dome/cone are brass shells with a white inner
 * liner and a glowing bulb peeking below the rim; globe is an opal sphere.
 */
export function makePendant(p: Params, m: FurnMats): THREE.Group {
  const style = str(p, 'style', 'dome')
  const dia = Math.max(0.12, num(p, 'dia', 0.4))
  const drop = num(p, 'drop', 0.9)
  const R = dia / 2
  const topY = -drop
  const parts: Part[] = []
  // ceiling canopy (top face 1 mm below the ceiling plane)
  parts.push(cyl(new THREE.Vector3(0, -0.001, 0), new THREE.Vector3(0, -0.02, 0), 0.05, 0.042, m.brass, 24))
  const linerMat = tinted(m.lampShade, '#f6f1e6')

  if (style === 'globe') {
    parts.push(cyl(new THREE.Vector3(0, topY + 0.014, 0), new THREE.Vector3(0, topY - 0.035, 0), 0.026, 0.026, m.brass, 20))
    parts.push(cyl(new THREE.Vector3(0, -0.018, 0), new THREE.Vector3(0, topY + 0.018, 0), 0.003, 0.003, m.blackMetal, 8))
    const g = new THREE.SphereGeometry(R, 40, 24)
    g.translate(0, topY - R, 0)
    parts.push({ geo: metreUV(g), mat: m.lampShade })
  } else {
    const H = style === 'cone' ? R * 0.95 : R * 0.62
    // brass cord fitter at the shade apex
    parts.push(cyl(new THREE.Vector3(0, topY + 0.006, 0), new THREE.Vector3(0, topY - 0.03, 0), 0.016, 0.016, m.brass, 14))
    parts.push(cyl(new THREE.Vector3(0, -0.018, 0), new THREE.Vector3(0, topY + 0.01, 0), 0.003, 0.003, m.blackMetal, 8))
    // outer brass shell (rim -> apex, outward normals)
    const outer: [number, number][] = []
    if (style === 'cone') {
      outer.push([R, -0.006], [R, 0.002], [R * 0.5, H * 0.55], [0.024, H])
    } else {
      outer.push([R - 0.002, -0.009], [R, -0.002])
      const N = 9
      for (let k = 1; k <= N; k++) {
        const u = k / N
        outer.push([R * Math.sqrt(Math.max(0, 1 - u * u)), H * u])
      }
    }
    parts.push(lathe(outer, 0, topY - H, 0, m.brass, 48))
    // white inner liner, profile reversed so it faces down into the bowl (>= 2 mm off the brass)
    const liner: [number, number][] = []
    if (style === 'cone') {
      liner.push([0.028, H - 0.004], [R * 0.5 - 0.004, H * 0.55 - 0.004], [R - 0.004, -0.012])
    } else {
      liner.push([0.005, H - 0.002])
      const N = 9
      for (let k = N - 1; k >= 1; k--) {
        const u = k / N
        liner.push([Math.max(0.006, R * Math.sqrt(1 - u * u) - 0.002), H * u - 0.002])
      }
      liner.push([R - 0.005, -0.012])
    }
    parts.push(lathe(liner, 0, topY - H, 0, linerMat, 48))
    // bulb hanging just below the rim, held by a small black socket
    const bulbR = Math.min(0.032, R * 0.32)
    const bulbY = topY - H - bulbR * 0.35
    const bg = new THREE.SphereGeometry(bulbR, 24, 16)
    bg.translate(0, bulbY, 0)
    parts.push({ geo: metreUV(bg), mat: m.glow })
    parts.push(cyl(new THREE.Vector3(0, topY - 0.02, 0), new THREE.Vector3(0, bulbY + bulbR - 0.004, 0), 0.011, 0.011, m.blackMetal, 10))
  }
  return mergeByMaterial(parts, 'pendant')
}

/**
 * Counter bar stool. Params: seatH (0.65), dia (0.35), seat 'fabric' | 'leather' (fabric).
 * Round padded seat on a black metal pan, four splayed black legs and a foot ring the legs
 * pierce at ankle height.
 */
export function makeBarStool(p: Params, m: FurnMats): THREE.Group {
  const seatH = num(p, 'seatH', 0.65)
  const R = Math.max(0.12, num(p, 'dia', 0.35)) / 2
  const seatMat = str(p, 'seat', 'fabric') === 'leather' ? m.leather : m.fabric
  const parts: Part[] = []
  // padded seat: flat bottom, rounded dome top
  const profile: [number, number][] = [
    [0.008, 0],
    [R - 0.02, 0],
    [R, 0.012],
    [R - 0.004, 0.034],
    [R * 0.8, 0.05],
    [R * 0.45, 0.062],
    [0.0005, 0.062],
  ]
  parts.push(lathe(profile, 0, seatH - 0.062, 0, seatMat, 48))
  // metal pan the cushion sits in and the legs enter
  parts.push(cyl(new THREE.Vector3(0, seatH - 0.075, 0), new THREE.Vector3(0, seatH - 0.058, 0), R - 0.01, R - 0.01, m.blackMetal, 28))
  // four splayed legs
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * (Math.PI / 2)
    const cx = Math.cos(a)
    const cz = Math.sin(a)
    parts.push(cyl(new THREE.Vector3(cx * 0.1, seatH - 0.072, cz * 0.1), new THREE.Vector3(cx * 0.165, 0, cz * 0.165), 0.016, 0.0125, m.blackMetal, 12))
  }
  // foot ring, centred on the leg axes at that height so the legs weld into it
  const ring = new THREE.TorusGeometry(0.148, 0.0085, 12, 56)
  ring.rotateX(Math.PI / 2)
  ring.translate(0, 0.15, 0)
  parts.push({ geo: metreUV(ring), mat: m.blackMetal })
  return mergeByMaterial(parts, 'barStool')
}
=== END FILE ===