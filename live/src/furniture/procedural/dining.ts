import * as THREE from 'three'
import {
  type FurnMats,
  type Params,
  type Part,
  bool,
  box,
  cushion,
  cyl,
  lathe,
  mergeByMaterial,
  metreUV,
  num,
  rbox,
  str,
  tinted,
} from '../kit'

/** Square tapered leg built from a 4-sided cylinder (flats aligned to x/z), metre UVs. */
function taperedSquareLeg(top: THREE.Vector3, bottom: THREE.Vector3, wTop: number, wBot: number, mat: THREE.Material, bevel = 0): Part {
  const dir = new THREE.Vector3().subVectors(top, bottom)
  const len = dir.length()
  const g = new THREE.CylinderGeometry(wTop / Math.SQRT2, wBot / Math.SQRT2, len, bevel ? 8 : 4, 1)
  if (bevel) {
    const pos = g.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i)
      if (Math.hypot(x, z) < 1e-5) continue
      const step = (Math.round(Math.atan2(x, z) / (Math.PI / 4)) + 8) % 8
      const half = (pos.getY(i) > 0 ? wTop : wBot) / 2
      const flat = half - bevel
      // Begin on the +z face and advance clockwise around the vertical axis.
      const [px, pz] = [[flat, half], [half, flat], [half, -flat], [flat, -half],
        [-flat, -half], [-half, -flat], [-half, flat], [-flat, half]][step]
      pos.setX(i, px)
      pos.setZ(i, pz)
    }
  } else g.rotateY(Math.PI / 4)
  const mesh = bevel ? g.toNonIndexed() : g
  if (bevel) mesh.computeVertexNormals()
  mesh.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()))
  mesh.translate((top.x + bottom.x) / 2, (top.y + bottom.y) / 2, (top.z + bottom.z) / 2)
  return { geo: metreUV(mesh), mat }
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
  const edge = p.looseEdgeFinish ? 0.006 : 0.012
  const parts: Part[] = []
  const top = p.top === 'stone' ? m.counter : wood
  if (p.shape === 'round' || p.shape === 'oval') {
    const r = len / 2
    const disc = lathe([[0, 0], [r - edge, 0], [r, edge], [r, topT - edge], [r - edge, topT], [0, topT]],
      0, h - topT, 0, top, 40)
    disc.geo.scale(1, 1, wid / len)
    parts.push(disc)
  } else parts.push(rbox(len, topT, wid, edge, 0, h - topT / 2, 0, top))
  const legs = str(p, 'legs', 'four')
  if (legs === 'pedestal') {
    const stone = p.base === 'stone'
    const profile: [number, number][] = stone
      ? [[0, 0], [0.29, 0], [0.30, 0.02], [0.25, h - topT - 0.014], [0.24, h - topT], [0, h - topT]]
      : [[0, 0], [0.235, 0], [0.24, 0.025], [0.18, 0.12], [0.132, h - topT], [0, h - topT + 0.006]]
    parts.push(lathe(profile, 0, 0, 0, stone ? m.counter : wood, 40))
  } else if (legs === 'trestle') {
    const slabX = Math.max(0.32, len / 2 - 0.32)
    for (const sx of [-1, 1]) {
      // slab top overlaps 6 mm into the tabletop so no coplanar seam
      parts.push(rbox(0.055, h - topT + 0.006, wid - 0.12, 0.006, sx * slabX, (h - topT + 0.006) / 2, 0, wood))
    }
    // stretcher ends buried 25 mm inside each slab
    parts.push(rbox(2 * (slabX - 0.0275) + 0.05, 0.07, 0.1, 0.006, 0, 0.16, 0, wood))
  } else {
    const inset = 0.08
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      parts.push(taperedSquareLeg(
        new THREE.Vector3(sx * (len / 2 - inset), h - topT + 0.008, sz * (wid / 2 - inset)),
        new THREE.Vector3(sx * (len / 2 - inset + 0.03), 0, sz * (wid / 2 - inset + 0.03)),
        0.062, 0.075, wood))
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
  const seatMat = p.seat === 'rush' ? (m.rattan ?? m.wood)
    : p.seat === 'cord' ? m.rug
      : str(p, 'fabric', 'accent') === 'main' ? m.fabric : m.fabricAccent
  if (p.style === 'molded' || p.style === 'barrel') return makeShellChair(p, m, wood, seatMat)
  const parts: Part[] = []
  // seat platform (rear posts pass through its back edge) + upholstered pad, front edge at z = +0.17
  parts.push(rbox(0.42, 0.026, 0.44, 0.007, 0, 0.421, -0.01, wood))
  parts.push(cushion(0.4, 0.038, 0.365, 0, 0.451, -0.012, seatMat, 0.3))
  const style = str(p, 'style', 'rail')
  if (p.easedEdges && style === 'cane') {
    parts.push(rbox(0.385, 0.009, 0.352, 0.004, 0, 0.464, -0.011, seatMat))
  }
  for (const sx of [-1, 1]) {
    const frontTop = new THREE.Vector3(sx * 0.185, 0.43, 0.155)
    const frontFoot = new THREE.Vector3(sx * 0.205, 0, 0.185)
    const backTop = new THREE.Vector3(sx * 0.185, 0.78, -0.265)
    const backFoot = new THREE.Vector3(sx * 0.185, 0, -0.2)
    if (p.easedEdges && (style === 'rail' || style === 'ladder')) {
      parts.push(taperedSquareLeg(frontTop, frontFoot, 0.039, 0.031, wood, 0.002))
      parts.push(taperedSquareLeg(backTop, backFoot, 0.034, 0.044, wood, 0.002))
    } else {
      parts.push(cyl(frontTop, frontFoot, 0.022, 0.017, wood, 12))
      parts.push(cyl(backFoot, backTop, 0.024, 0.019, wood, 12))
    }
  }
  // bent crest + mid rails (ends land exactly on the post centre-line at that height)
  if (style === 'cane') {
    parts.push(...curvedRail(0.43, 0.735, -0.2613, 0.024, 0.052, 0.018, wood))
    parts.push(...curvedRail(0.43, 0.555, -0.237, 0.023, 0.044, 0.014, wood))
    const panel = rbox(0.35, 0.166, 0.016, 0.007, 0, 0.645, -0.249, m.cane ?? m.rattan ?? wood)
    parts.push(panel)
  } else if (style === 'shell') {
    parts.push(...curvedRail(0.43, 0.68, -0.252, 0.032, 0.19, 0.026, wood))
  } else {
    parts.push(...curvedRail(0.43, 0.735, -0.2613, 0.022, 0.085, 0.02, wood))
    parts.push(...curvedRail(0.43, 0.6, -0.25, 0.02, 0.07, 0.018, wood))
    if (style === 'ladder') {
      parts.push(...curvedRail(0.43, 0.52, -0.242, 0.02, 0.045, 0.015, wood))
    }
  }
  return mergeByMaterial(parts, 'diningChair')
}

function makeShellChair(p: Params, m: FurnMats, wood: THREE.Material, seatMat: THREE.Material): THREE.Group {
  const barrel = p.style === 'barrel'
  const shell = barrel ? seatMat : tinted(m.ceramic, str(p, 'shell', '#e9dfc7'))
  const parts: Part[] = []
  parts.push(cushion(0.42, barrel ? 0.075 : 0.043, 0.43, 0, 0.43, -0.035, shell, 0.3))
  const back = new THREE.LatheGeometry([
    new THREE.Vector2(0.235, 0), new THREE.Vector2(0.244, 0.035),
    new THREE.Vector2(0.261, 0.28), new THREE.Vector2(0.257, 0.326),
    new THREE.Vector2(0.228, 0.326), new THREE.Vector2(0.223, 0.28), new THREE.Vector2(0.203, 0),
  ], 24, Math.PI * (barrel ? 0.49 : 0.62), Math.PI * (barrel ? 1.02 : 0.76))
  back.translate(0, 0.425, -0.028)
  parts.push({ geo: metreUV(back), mat: shell })
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    parts.push(cyl(new THREE.Vector3(x * 0.125, 0.42, z * 0.13 - 0.03),
      new THREE.Vector3(x * 0.193, 0, z * 0.202 - 0.03), 0.022, 0.014, wood, 10))
    if (!barrel) parts.push(cyl(new THREE.Vector3(x * 0.158, 0.18, z * 0.16 - 0.03),
      new THREE.Vector3(-x * 0.128, 0.39, z * 0.13 - 0.03), 0.0038, 0.0038, m.blackMetal, 6))
  }
  return mergeByMaterial(parts, 'diningChair')
}

/**
 * Table + chairs. Params: len, wid, h, legs (table), chairs (6), ends (true: head chairs
 * when chairs >= 6), fabric/wood (chairs). Chairs are tucked so the seat front sits 80 mm
 * under the tabletop edge.
 */
export function makeDiningSet(p: Params, m: FurnMats, models?: {
  table: THREE.Object3D | null
  chair: THREE.Object3D | null
}): THREE.Group {
  const len = num(p, 'len', 2.2)
  const wid = num(p, 'wid', 0.95)
  const chairs = Math.max(2, Math.round(num(p, 'chairs', 6)))
  const endCount = bool(p, 'ends', true) && chairs >= 6 ? 2 : 0
  const sideA = Math.ceil((chairs - endCount) / 2)
  const sideB = chairs - endCount - sideA
  const tuck = 0.09 // seat front (0.17) ends up 80 mm under the edge
  const spacing = Math.min(0.68, (len - 0.7) / Math.max(1, Math.max(sideA, sideB) - 1))

  const group = new THREE.Group()
  group.name = 'diningSet'
  group.add(models?.table ?? makeDiningTable(p, m))
  const place = (x: number, z: number, rot: number): void => {
    const chair = models?.chair?.clone(true) ?? makeDiningChair(p, m)
    chair.position.set(x, 0, z)
    chair.rotation.y = rot
    group.add(chair)
  }
  // long sides: sideA faces -z (toward the table), sideB faces +z
  for (const [n, sz, rot] of [[sideA, 1, Math.PI], [sideB, -1, 0]] as Array<[number, number, number]>) {
    for (let i = 0; i < n; i++) place((i - (n - 1) / 2) * spacing, sz * (wid / 2 + tuck), rot)
  }
  // heads when requested
  for (const sx of endCount === 2 ? [-1, 1] : []) {
    place(sx * (len / 2 + tuck), 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2)
  }
  return group
}

/**
 * Pendant light. ORIGIN IS THE CEILING (y = 0 at ceiling, everything hangs at negative y).
 * Params: style 'dome' | 'globe' | 'cone' (dome), dia (0.40), drop (0.9) — shade top at
 * y = -drop. A canopy and rigid stem connect the ceiling to the shade.
 */
export function pendantShadeDepth(p: Params): number {
  const style = str(p, 'style', 'dome')
  const radius = Math.max(0.12, num(p, 'dia', 0.4) / 2)
  if (style === 'globe') return 2 * radius
  if (style === 'paper') return radius * 1.7
  if (style === 'washi') return radius * 2.45
  if (style === 'drum') return radius * 0.8
  if (style === 'woven' || style === 'bell') return radius * 1.14
  return radius * (style === 'cone' ? 0.95 : 0.62) + 0.012
}

export function makePendant(p: Params, m: FurnMats): THREE.Group {
  const style = str(p, 'style', 'dome')
  const R = Math.max(0.12, num(p, 'dia', 0.4) / 2)
  const topY = -Math.max(0.045, num(p, 'drop', 0.9))
  const depth = pendantShadeDepth(p)
  const sourceY = topY - depth * 0.65
  const parts: Part[] = []
  const mount = mergeByMaterial([
    cyl(new THREE.Vector3(0, 0.003, 0), new THREE.Vector3(0, -0.026, 0), 0.056, 0.048, m.brass, 24),
    cyl(new THREE.Vector3(0, -0.021, 0), new THREE.Vector3(0, topY - 0.006, 0), 0.007, 0.007, m.blackMetal, 12),
  ], 'pendant-mount')
  const assemble = () => {
    const shade = mergeByMaterial(parts, 'pendant-shade')
    const group = new THREE.Group().add(mount, shade)
    group.name = 'pendant'
    group.userData.lightSource = [0, sourceY, 0]
    return group
  }

  if (style === 'drum') {
    const h = depth
    parts.push(cyl(new THREE.Vector3(0, topY + 0.007, 0), new THREE.Vector3(0, topY - 0.015, 0), 0.021, 0.021, m.brass, 16))
    parts.push(lathe([[0, h - 0.004], [R - 0.003, h - 0.004]], 0, topY - h, 0, m.lampShade, 32))
    parts.push(lathe([[R, 0], [R, h], [R - 0.006, h], [R - 0.006, 0], [R, 0]], 0, topY - h, 0, m.lampShade, 32))
    parts.push(lathe([[0, 0], [R - 0.009, 0]], 0, topY - h + 0.014, 0, m.lampShade, 32))
    return assemble()
  }

  if (style === 'globe') {
    parts.push(cyl(new THREE.Vector3(0, topY + 0.014, 0), new THREE.Vector3(0, topY - 0.035, 0), 0.026, 0.026, m.brass, 20))
    const g = new THREE.SphereGeometry(R, 40, 24)
    g.translate(0, topY - R, 0)
    parts.push({ geo: metreUV(g), mat: m.lampShade })
    return assemble()
  }

  if (style === 'bell') {
    const height = depth
    const shell = tinted(m.plaster ?? m.ceramic, '#eee4d5')
    const profile: [number, number][] = [[R, 0], [R, height * 0.09], [R * 0.77, height * 0.27],
      [R * 0.62, height * 0.55], [R * 0.56, height * 0.85], [R * 0.40, height],
      [0.019, height], [0.019, height - 0.01], [R * 0.38, height - 0.01],
      [R * 0.54, height * 0.76], [R * 0.62, height * 0.35], [R - 0.012, 0], [R, 0]]
    parts.push(lathe(profile, 0, topY - height, 0, shell, 36))
    parts.push(cyl(new THREE.Vector3(0, topY + 0.008, 0), new THREE.Vector3(0, topY - 0.008, 0), 0.021, 0.021, m.brass, 16))
    parts.push(cyl(new THREE.Vector3(0, topY - height + 0.026, 0),
      new THREE.Vector3(0, topY - height + 0.035, 0), R * 0.5, R * 0.5, m.lampShade, 24))
    return assemble()
  }

  if (style === 'paper' || style === 'washi' || style === 'woven') {
    const paper = style !== 'woven'
    const height = depth
    const steps = paper ? 28 : 16
    const profile = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
      const u = i / steps
      const radius = style === 'washi' ? R * (0.79 + 0.12 * Math.sin(Math.PI * u)) * (i % 2 ? 0.945 : 1)
        : paper ? R * Math.sin(Math.PI * (0.14 + 0.72 * u)) * (i % 2 ? 0.93 : 1)
        : R * (0.36 + 0.64 * (1 - u ** 2))
      return [radius, height * u]
    })
    if (paper) {
      parts.push(lathe(profile, 0, topY - height, 0, (m.paper ?? m.lampShade), 28))
      parts.push(cyl(new THREE.Vector3(0, topY + 0.013, 0), new THREE.Vector3(0, topY - 0.011, 0), R * 0.25, R * 0.25, m.blackMetal, 14))
    }
    else {
      parts.push(lathe(profile, 0, topY - height, 0, (m.rattan ?? m.wood), 36))
      for (let i = 1; i < profile.length - 1; i += 2) {
        const [radius, y] = profile[i]
        parts.push(lathe([[radius, y - 0.003], [radius + 0.004, y], [radius, y + 0.003]], 0, topY - height, 0, m.woodDark, 28))
      }
    }
    parts.push(cyl(new THREE.Vector3(0, topY + 0.009, 0), new THREE.Vector3(0, topY - 0.008, 0), R * 0.46, R * 0.46, m.blackMetal, 22))
    parts.push(cyl(new THREE.Vector3(0, topY - height + 0.028, 0), new THREE.Vector3(0, topY - height + 0.04, 0), R * 0.36, R * 0.36, m.lampShade, 32))
    return assemble()
  }

  const H = depth - 0.012
  // brass cord fitter at the shade apex + cord up to the canopy
  parts.push(cyl(new THREE.Vector3(0, topY + 0.006, 0), new THREE.Vector3(0, topY - 0.03, 0), 0.016, 0.016, m.brass, 14))
  // outer brass shell (rim -> apex); the dome is built from a quarter-circle profile
  const outer: [number, number][] = []
  if (style === 'cone') {
    outer.push([R, -0.006], [R, 0.002], [R * 0.5, H * 0.55], [0.024, H])
  } else {
    outer.push([R - 0.002, -0.009], [R, -0.002])
    for (let k = 1; k <= 9; k++) {
      const u = k / 9
      outer.push([R * Math.sqrt(Math.max(0, 1 - u * u)), H * u])
    }
  }
  const shell = style === 'ceramic' ? tinted(m.ceramic, '#e8ddc9')
    : p.finish === 'plaster' ? tinted(m.plaster ?? m.ceramic, '#e9dece') : m.brass
  parts.push(lathe(outer, 0, topY - H, 0, shell, 48))
  // white inner liner, profile reversed so it faces down into the bowl (>= 2 mm off the brass)
  const liner: [number, number][] = []
  if (style === 'cone') {
    liner.push([0.028, H - 0.004], [R * 0.5 - 0.004, H * 0.55 - 0.004], [R - 0.004, -0.012])
  } else {
    liner.push([0.005, H - 0.002])
    for (let k = 8; k >= 1; k--) {
      const u = k / 9
      liner.push([Math.max(0.006, R * Math.sqrt(1 - u * u) - 0.002), H * u - 0.002])
    }
    liner.push([R - 0.005, -0.012])
  }
  parts.push(lathe(liner, 0, topY - H, 0, tinted(m.lampShade, '#f6f1e6'), 48))
  // Keep the bulb and light origin inside the shade.
  const bulbR = Math.min(0.03, depth * 0.25)
  const bulbY = sourceY
  const bg = new THREE.SphereGeometry(bulbR, 24, 16)
  bg.translate(0, bulbY, 0)
  parts.push({ geo: metreUV(bg), mat: m.glow })
  parts.push(cyl(new THREE.Vector3(0, topY - 0.02, 0), new THREE.Vector3(0, bulbY + bulbR - 0.004, 0), 0.011, 0.011, m.blackMetal, 10))
  return assemble()
}

/**
 * Counter bar stool. Params: seatH (0.65), dia (0.35), seat 'fabric' | 'leather' (fabric).
 * Round padded seat on a black metal pan, four splayed black legs and a foot ring the legs
 * pierce at ankle height.
 */
export function makeBarStool(p: Params, m: FurnMats): THREE.Group {
  const seatH = num(p, 'seatH', 0.65)
  const R = Math.max(0.12, num(p, 'dia', 0.35)) / 2
  const woven = p.style === 'rattan'
  const timber = woven || p.frame === 'wood'
  const frame = timber ? m.wood : m.blackMetal
  const seatMat = woven ? (m.rattan ?? m.wood) : p.seat === 'leather' ? m.leather : timber ? m.wood : m.fabric
  const parts: Part[] = []
  if (p.style === 'monolith' || p.style === 'swivel') {
    const plaster = p.style === 'monolith'
    const base = plaster ? m.counter : m.woodDark
    const profile: [number, number][] = plaster
      ? [[0, 0], [R * 0.87, 0], [R, 0.022], [R * 0.73, seatH * 0.25], [R * 0.57, seatH * 0.78], [R * 0.91, seatH - 0.044], [0, seatH - 0.044]]
      : [[0, 0], [R, 0], [R, 0.014], [R * 0.64, 0.038], [R * 0.20, 0.066], [R * 0.20, seatH - 0.055], [R * 0.61, seatH - 0.04], [0, seatH - 0.04]]
    parts.push(lathe(profile, 0, 0, 0, base, 32))
    parts.push(cushion(2 * R, 0.057, 2 * R, 0, seatH - 0.025, 0, plaster ? m.fabric : m.leather, 0.22))
    if (!plaster) {
      const footrest = new THREE.TorusGeometry(R * 0.83, 0.009, 6, 28)
      footrest.rotateX(Math.PI / 2).translate(0, 0.19, 0)
      parts.push({ geo: metreUV(footrest), mat: m.brass })
      parts.push(box(R * 1.61, 0.016, 0.016, 0, 0.19, 0, m.brass))
    }
    return mergeByMaterial(parts, 'barStool')
  }
  if (p.style === 'saddle' || p.style === 'cane') {
    const cane = p.style === 'cane'
    const timber = m.wood
    parts.push(rbox(R * 1.93, 0.065, R * 1.72, 0.025, 0, seatH - 0.035, 0, timber))
    if (cane) {
      parts.push(cushion(R * 1.82, 0.041, R * 1.62, 0, seatH, 0, p.seat === 'leather' ? m.leather : m.rattan ?? m.fabric, 0.16))
      parts.push(rbox(R * 1.78, 0.122, 0.023, 0.009, 0, seatH + 0.109, -R * 0.78, m.cane ?? m.wood))
      parts.push(...curvedRail(R * 1.94, seatH + 0.177, -R * 0.78, 0.020, 0.025, 0.024, timber))
    } else {
      for (const x of [-1, 1]) {
        const wing = rbox(R * 0.97, 0.047, R * 1.70, 0.016, 0, 0, 0, timber)
        wing.geo.rotateZ(x * 0.14).translate(x * R * 0.47, seatH - 0.006, 0)
        parts.push(wing)
      }
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      parts.push(taperedSquareLeg(new THREE.Vector3(x * R * 0.74, cane && z < 0 ? seatH + 0.174 : seatH - 0.02, z * R * 0.72),
        new THREE.Vector3(x * R * 0.85, 0, z * R * 0.83), 0.035, 0.025, timber, 0.003))
    }
    for (const z of [-1, 1]) parts.push(rbox(R * 1.65, 0.026, 0.026, 0.004, 0, 0.20, z * R * 0.78, timber))
    return mergeByMaterial(parts, 'barStool')
  }
  // padded seat: flat bottom, rounded dome top
  parts.push(lathe([
    [0.008, 0], [R - 0.02, 0], [R, 0.012], [R - 0.004, 0.034], [R * 0.8, 0.05], [R * 0.45, 0.062], [0.0005, 0.062],
  ], 0, seatH - 0.062, 0, seatMat, 48))
  // metal pan the cushion sits in and the legs enter
  parts.push(cyl(new THREE.Vector3(0, seatH - 0.075, 0), new THREE.Vector3(0, seatH - 0.058, 0), R - 0.01, R - 0.01, frame, 28))
  // four splayed legs
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * (Math.PI / 2)
    parts.push(cyl(new THREE.Vector3(Math.cos(a) * 0.1, seatH - 0.072, Math.sin(a) * 0.1), new THREE.Vector3(Math.cos(a) * 0.165, 0, Math.sin(a) * 0.165), 0.016, 0.0125, frame, 12))
  }
  // foot ring, centred on the leg axes at that height so the legs weld into it
  const ring = new THREE.TorusGeometry(0.148, 0.0085, 12, 56)
  ring.rotateX(Math.PI / 2)
  ring.translate(0, 0.15, 0)
  parts.push({ geo: metreUV(ring), mat: frame })
  if (woven) {
    const back = new THREE.LatheGeometry([
      new THREE.Vector2(R - 0.011, 0), new THREE.Vector2(R + 0.015, 0.15),
      new THREE.Vector2(R + 0.024, 0.15), new THREE.Vector2(R + 0.001, 0),
    ], 20, Math.PI * 0.55, Math.PI * 0.9)
    back.translate(0, seatH - 0.012, 0)
    parts.push({ geo: metreUV(back), mat: (m.rattan ?? m.wood) }, box(R * 1.2, 0.022, R, 0, seatH + 0.008, 0, m.fabric))
  }
  return mergeByMaterial(parts, 'barStool')
}
