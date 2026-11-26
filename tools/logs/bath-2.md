# bath iter 2 (opencode-go/glm-5.3)

usage: {"input_tokens":917,"output_tokens":41620,"cache_read_input_tokens":3136,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.18522716,"allowance":0.05556815,"tokens":{"input":917,"output":41620,"reasoning":36493,"cache_read":3136,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/furniture/procedural/bath.ts ===
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { type FurnMats, type Params, type Part, box, cyl, mergeByMaterial, metreUV, num, rbox, tube } from '../kit'

// ---------------------------------------------------------------------------------------------
// Bathroom furniture. Every generator follows the kit contract: origin = footprint centre on
// the floor, item faces +Z, wall side is -Z where relevant, metres, palette materials only.
// ---------------------------------------------------------------------------------------------

/** Floating wall-hung vanity: cabinet + undermount basins + wall faucets + mirrors + sconces. */
export function makeVanity(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 1.2)
  const depth = num(p, 'depth', 0.52)
  const n = num(p, 'sinks', 1) >= 2 ? 2 : 1
  const parts: Part[] = []

  const yBot = 0.38 // cabinet underside, floats above floor (wall-hung)
  const yCab = 0.83 // top of cabinet sides
  const ct = 0.03 // counter thickness
  const yTop = yCab + ct
  const cabD = depth - 0.05 // cabinet depth (counter overhangs the front)
  const cabBack = -depth / 2
  const cabFront = cabBack + cabD

  // ---- carcass (bottom, sides, back) ----------------------------------------------------------
  parts.push(box(len, 0.018, cabD, 0, yBot + 0.009, cabBack + cabD / 2, m.cabinet))
  const sideH = yCab - 0.001 - yBot
  const sideY = (yBot + yCab - 0.001) / 2
  for (const s of [-1, 1]) {
    parts.push(box(0.018, sideH, cabD, s * (len / 2 - 0.009), sideY, cabBack + cabD / 2, m.cabinet))
  }
  parts.push(box(len - 0.036, sideH, 0.01, 0, sideY, cabBack + 0.005, m.cabinet))

  // ---- drawers: two per sink bay, 3 mm shadow gaps, integrated finger-pull groove --------------
  const bw = len / n
  const zf = cabFront + 0.002 // drawer front face, 2 mm proud of the sides
  const zc = zf - 0.009
  const centers: number[] = []
  for (let i = 0; i < n; i++) centers.push(-len / 2 + bw * (i + 0.5))

  for (const cx of centers) {
    const fw = bw - 0.006
    const fronts: [number, number][] = [[0.4, 0.6115], [0.6145, 0.826]]
    for (const [yb, yt] of fronts) {
      const dh = yt - yb
      parts.push(box(fw, dh - 0.024, 0.018, cx, yb + (dh - 0.024) / 2, zc, m.cabinet))
      parts.push(box(fw, 0.012, 0.018, cx, yt - 0.006, zc, m.cabinet))
      // recessed dark strip just under the top edge = finger pull
      parts.push(box(fw - 0.04, 0.012, 0.012, cx, yt - 0.018, zf - 0.012, m.blackMetal))
    }
  }

  // ---- counter with real cut-outs around the undermount basins --------------------------------
  const hw = Math.min(0.46, bw - 0.12)
  const hd = 0.32
  const hzc = depth / 2 - 0.05 - hd / 2
  const cy = yTop - ct / 2
  parts.push(box(len, ct, hzc - hd / 2 + depth / 2, 0, cy, (-depth / 2 + hzc - hd / 2) / 2, m.counter))
  parts.push(box(len, ct, depth / 2 - (hzc + hd / 2), 0, cy, (hzc + hd / 2 + depth / 2) / 2, m.counter))
  const edges: number[] = [-len / 2]
  for (const cx of centers) edges.push(cx - hw / 2, cx + hw / 2)
  edges.push(len / 2)
  for (let j = 0; j < edges.length - 1; j += 2) {
    const a = edges[j], b = edges[j + 1]
    if (b - a > 0.004) parts.push(box(b - a, ct, hd, (a + b) / 2, cy, hzc, m.counter))
  }

  // ---- undermount porcelain basin shells (6 mm reveal below the counter surface) ---------------
  for (const cx of centers) {
    const bd = 0.15, tw = 0.012
    const yT = yTop - 0.006
    const ow = hw - 0.004, od = hd - 0.004
    const yB = yT - bd
    const ym = (yB + yT) / 2
    parts.push(box(ow, tw, od, cx, yB + tw / 2, hzc, m.porcelain))
    parts.push(box(ow, bd, tw, cx, ym, hzc + od / 2 - tw / 2, m.porcelain))
    parts.push(box(ow, bd, tw, cx, ym, hzc - od / 2 + tw / 2, m.porcelain))
    for (const s of [-1, 1]) {
      parts.push(box(tw, bd, od - 2 * tw, cx + s * (ow / 2 - tw / 2), ym, hzc, m.porcelain))
    }
  }

  // ---- backsplash ------------------------------------------------------------------------------
  parts.push(box(len, 0.25, 0.014, 0, yTop + 0.001 + 0.125, cabBack + 0.007, m.tile))

  // ---- wall-mounted faucets above the backsplash ------------------------------------------------
  for (let i = 0; i < n; i++) {
    const cx = centers[i]
    parts.push(cyl(new THREE.Vector3(cx, 1.24, cabBack + 0.004), new THREE.Vector3(cx, 1.24, cabBack + 0.012), 0.03, 0.03, m.brass, 20))
    parts.push(tube([
      new THREE.Vector3(cx, 1.26, cabBack - 0.012),
      new THREE.Vector3(cx, 1.27, cabBack + 0.2),
      new THREE.Vector3(cx, 1.25, hzc + 0.02),
      new THREE.Vector3(cx, 1.2, hzc + 0.03),
    ], 0.012, m.brass, 24))
    const hx = n === 1 ? cx + 0.17 : cx + (i === 0 ? -0.17 : 0.17)
    parts.push(cyl(new THREE.Vector3(hx, 1.15, cabBack + 0.003), new THREE.Vector3(hx, 1.15, cabBack + 0.01), 0.018, 0.018, m.brass, 14))
    parts.push(cyl(new THREE.Vector3(hx, 1.15, cabBack + 0.008), new THREE.Vector3(hx, 1.22, cabBack + 0.026), 0.007, 0.007, m.brass, 10))
    parts.push(cyl(new THREE.Vector3(hx, 1.21, cabBack + 0.026), new THREE.Vector3(hx, 1.228, cabBack + 0.026), 0.011, 0.008, m.brass, 10))
  }

  // ---- mirrors with slim brass frames -----------------------------------------------------------
  const mw = Math.min(0.6, bw - 0.1)
  const mh = 0.85
  const my = 1.15 + mh / 2
  const mz = cabBack + 0.012
  for (const cx of centers) {
    parts.push(rbox(mw, mh, 0.012, 0.025, cx, my, cabBack + 0.006, m.mirror))
    parts.push(box(mw + 0.028, 0.014, 0.02, cx, my + mh / 2 + 0.007, mz, m.brass))
    parts.push(box(mw + 0.028, 0.014, 0.02, cx, my - mh / 2 - 0.007, mz, m.brass))
    for (const s of [-1, 1]) {
      parts.push(box(0.014, mh + 0.028, 0.02, cx + s * (mw / 2 + 0.007), my, mz, m.brass))
    }
  }

  // ---- slim vertical sconces beside the mirrors (centred at 1.55) -------------------------------
  const sconceX: number[] = n === 1
    ? [centers[0] - (mw / 2 + 0.1), centers[0] + (mw / 2 + 0.1)]
    : [centers[0] - (bw / 2 + 0.1), centers[n - 1] + (bw / 2 + 0.1)]
  for (const sx of sconceX) {
    parts.push(rbox(0.02, 0.34, 0.012, 0.004, sx, 1.55, cabBack + 0.007, m.brass))
    for (const hy of [1.42, 1.68]) {
      parts.push(cyl(new THREE.Vector3(sx, hy, cabBack + 0.012), new THREE.Vector3(sx, hy, cabBack + 0.03), 0.005, 0.005, m.brass, 8))
    }
    parts.push(cyl(new THREE.Vector3(sx, 1.4, cabBack + 0.038), new THREE.Vector3(sx, 1.7, cabBack + 0.038), 0.018, 0.018, m.glow, 14))
    parts.push(cyl(new THREE.Vector3(sx, 1.388, cabBack + 0.038), new THREE.Vector3(sx, 1.402, cabBack + 0.038), 0.021, 0.021, m.brass, 14))
    parts.push(cyl(new THREE.Vector3(sx, 1.698, cabBack + 0.038), new THREE.Vector3(sx, 1.712, cabBack + 0.038), 0.021, 0.021, m.brass, 14))
  }

  return mergeByMaterial(parts, 'vanity')
}

/** Modern one-piece rimless toilet: tank at -Z, bowl, closed soft seat + lid, chrome flush button. */
export function makeToilet(p: Params, m: FurnMats): THREE.Group {
  const sh = num(p, 'seatH', 0.42) // seat height
  const k = sh / 0.42
  const parts: Part[] = []
  const zC = 0.06 // bowl centre offset (tank sits behind at -Z)
  const sZ = 1.35 // depth stretch of the elliptical bowl

  // bowl outer shell (pedestal flaring into the bowl)
  const bowlProf: [number, number][] = [
    [0.1, 0], [0.115, 0.1 * k], [0.14, 0.29 * k], [0.165, 0.52 * k], [0.18, 0.76 * k], [0.185, 0.95 * k], [0.185, sh],
  ]
  const bowl = new THREE.LatheGeometry(bowlProf.map(([r, h]) => new THREE.Vector2(r, h)), 48)
  bowl.scale(1, 1, sZ)
  bowl.translate(0, 0, zC)
  parts.push({ geo: metreUV(bowl), mat: m.porcelain })

  // recessed dish (rimless inner channel floor)
  const dishProf: [number, number][] = [[0, 0.833 * sh], [0.1, 0.893 * sh], [0.15, 0.952 * sh], [0.184, sh]]
  const dish = new THREE.LatheGeometry(dishProf.map(([r, h]) => new THREE.Vector2(r, h)), 48)
  dish.scale(1, 1, sZ)
  dish.translate(0, 0, zC)
  parts.push({ geo: metreUV(dish), mat: m.porcelain })

  // pedestal foot on the floor
  parts.push(rbox(0.24, 0.02, 0.36, 0.006, 0, 0.01, zC, m.porcelain))

  // tank against the wall + one-piece bridge shroud
  parts.push(rbox(0.37, 0.5, 0.17, 0.015, 0, 0.49, -0.265, m.porcelain))
  parts.push(rbox(0.22, 0.2, 0.18, 0.02, 0, 0.36, -0.1, m.porcelain))

  // flush button on the tank top
  parts.push(rbox(0.1, 0.009, 0.045, 0.003, 0, 0.7455, -0.265, m.chrome))

  // seat ring resting on the rim
  const seat = new THREE.TorusGeometry(0.172, 0.013, 10, 48)
  seat.rotateX(Math.PI / 2)
  seat.scale(1, 1, sZ)
  seat.translate(0, sh + 0.014, zC)
  parts.push({ geo: metreUV(seat), mat: m.porcelain })

  // soft closed lid
  const lid = new RoundedBoxGeometry(0.375, 0.032, 0.335, 3, 0.014)
  lid.scale(1, 1, 1.5)
  lid.translate(0, sh + 0.044, zC)
  parts.push({ geo: metreUV(lid), mat: m.porcelain })

  // lid hinges reaching back to the tank
  for (const s of [-1, 1]) {
    parts.push(box(0.05, 0.018, 0.06, s * 0.09, sh + 0.03, -0.185, m.chrome))
  }

  return mergeByMaterial(parts, 'toilet')
}

/** Freestanding oval soaking tub with a real wall thickness + floor-mounted brass tub filler at +X. */
export function makeTub(p: Params, m: FurnMats): THREE.Group {
  const len = num(p, 'len', 1.7)
  const wid = num(p, 'wid', 0.8)
  const rimH = num(p, 'rimH', 0.58)
  const parts: Part[] = []

  // closed profile: outer wall up, thin rounded rim over, inner wall down to the floor of the basin
  const prof: [number, number][] = [
    [0.0, 0.0], [0.3, 0.0], [0.355, 0.012], [0.385, 0.16], [0.398, 0.34],
    [0.4, 0.5], [0.4, 0.552], [0.396, 0.572], [0.382, 0.58], [0.362, 0.572],
    [0.352, 0.545], [0.345, 0.42], [0.318, 0.22], [0.235, 0.145], [0.12, 0.125], [0.0, 0.122],
  ]
  const shell = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), 64)
  shell.scale(len / 2 / 0.4, rimH / 0.58, wid / 2 / 0.4)
  parts.push({ geo: metreUV(shell), mat: m.porcelain })

  // floor-mounted tub filler at the +X end
  const fx = len / 2 + 0.03
  parts.push(cyl(new THREE.Vector3(fx, 0, 0), new THREE.Vector3(fx, 0.03, 0), 0.07, 0.055, m.brass, 24))
  parts.push(cyl(new THREE.Vector3(fx, 0.02, 0), new THREE.Vector3(fx, 0.92, 0), 0.024, 0.024, m.brass, 14))
  parts.push(tube([
    new THREE.Vector3(fx, 0.9, 0),
    new THREE.Vector3(fx, 1.02, 0),
    new THREE.Vector3(fx - 0.1, 1.06, 0),
    new THREE.Vector3(fx - 0.18, 1.01, 0),
    new THREE.Vector3(fx - 0.22, 0.9, 0),
  ], 0.02, m.brass, 32))
  // cross lever handle
  parts.push(cyl(new THREE.Vector3(fx, 0.86, -0.06), new THREE.Vector3(fx, 0.86, 0.06), 0.009, 0.009, m.brass, 10))

  return mergeByMaterial(parts, 'tub')
}

/** Walk-in corner shower (walls at -X and -Z): tray, linear drain, fixed glass, rain head, valve. */
export function makeShower(p: Params, m: FurnMats): THREE.Group {
  const w = num(p, 'w', 1.2)
  const d = num(p, 'd', 0.9)
  const parts: Part[] = []
  const back = -d / 2
  const left = -w / 2

  // low tray with a slight bevel
  parts.push(rbox(w, 0.03, d, 0.004, 0, 0.015, 0, m.tile))

  // linear drain strip near the back wall
  const dw = Math.min(0.7, w - 0.3)
  parts.push(box(dw, 0.005, 0.05, 0, 0.0335, back + 0.15, m.chrome))

  // fixed glass panel along the +Z side, walk-in gap at the +X end
  const gw = Math.min(0.9, w - 0.28)
  const gx0 = left + 0.01
  const gx1 = gx0 + gw
  const gz = d / 2 - 0.005
  parts.push(box(gw, 2.0, 0.01, (gx0 + gx1) / 2, 1.05, gz, m.glass))
  // bottom rail seated into the tray
  parts.push(box(gw, 0.024, 0.016, (gx0 + gx1) / 2, 0.04, gz, m.blackMetal))
  // top support bar running to the wall corner at -X
  const barLen = gx1 + 0.01 - left
  parts.push(box(barLen, 0.014, 0.02, (left + gx1 + 0.01) / 2, 2.055, gz, m.blackMetal))

  // wall-mounted rain head on the -Z wall at 2.1
  parts.push(cyl(new THREE.Vector3(0, 2.1, back + 0.004), new THREE.Vector3(0, 2.1, back + 0.012), 0.03, 0.03, m.brass, 16))
  parts.push(cyl(new THREE.Vector3(0, 2.1, back), new THREE.Vector3(0, 2.1, back + 0.29), 0.014, 0.012, m.brass, 12))
  parts.push(cyl(new THREE.Vector3(0, 2.1, back + 0.27), new THREE.Vector3(0, 2.085, back + 0.33), 0.014, 0.014, m.brass, 10))
  parts.push(cyl(new THREE.Vector3(0, 2.09, back + 0.34), new THREE.Vector3(0, 2.065, back + 0.34), 0.125, 0.125, m.brass, 28))

  // valve trim plate + lever handle at 1.1
  const vx = left + 0.32
  parts.push(box(0.16, 0.24, 0.008, vx, 1.1, back + 0.004, m.brass))
  parts.push(cyl(new THREE.Vector3(vx, 1.1, back + 0.008), new THREE.Vector3(vx, 1.1, back + 0.045), 0.02, 0.02, m.chrome, 12))
  parts.push(box(0.012, 0.012, 0.1, vx, 1.1, back + 0.09, m.chrome))

  return mergeByMaterial(parts, 'shower')
}
=== END FILE ===