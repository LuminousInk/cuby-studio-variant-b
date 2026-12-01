import * as THREE from 'three'
import type { OpeningSpec, V2 } from '../model/spec'
import { GeoBuilder, v3 } from './geo'
import type { WallFrame } from './walls'

// Windows, sliders, doors and garage doors placed in wall openings.
// Local opening frame: X along the wall (a->b), Y up, Z toward the outside (or wall left for partitions).

export const EXTERIOR_FRAME_INSET = 0.045

interface OFrame {
  o: THREE.Vector3
  x: THREE.Vector3
  z: THREE.Vector3
  rotY: number
}

function oframe(f: WallFrame, op: OpeningSpec, elev: number): OFrame {
  const o = v3(f.a[0] + f.dir[0] * op.at, elev, f.a[1] + f.dir[1] * op.at)
  const x = v3(f.dir[0], 0, f.dir[1])
  const zN = f.nOut ?? f.nl
  const z = v3(zN[0], 0, zN[1])
  // box local x must map to +/- x, local z to +/- z: rotation with local x = -dir (see walls.ts) works for symmetric boxes
  const rotY = Math.atan2(f.dir[0], f.dir[1]) + Math.PI / 2
  return { o, x, z, rotY }
}

function P(F: OFrame, lx: number, ly: number, lz: number): THREE.Vector3 {
  return F.o.clone().addScaledVector(F.x, lx).add(v3(0, ly, 0)).addScaledVector(F.z, lz)
}

function member(gb: GeoBuilder, key: string, F: OFrame, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): void {
  // box with size along (x = wall dir, y = up, z = depth)
  gb.box(key, P(F, cx, cy, cz), v3(sx, sy, sz), F.rotY)
}

function frameMember(gb: GeoBuilder, F: OFrame, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): void {
  const horizontal = sx >= sy
  const axis = horizontal ? F.x : v3(0, 1, 0)
  const across = new THREE.Vector3().crossVectors(F.z, axis)
  const halfLength = (horizontal ? sx : sy) / 2, halfFace = (horizontal ? sy : sx) / 2, halfDepth = sz / 2
  const bevel = Math.min(0.0025, halfFace / 3, halfDepth / 3)
  const a = halfFace, b = halfDepth
  const section: V2[] = [
    [-a + bevel, -b], [a - bevel, -b], [a, -b + bevel], [a, b - bevel],
    [a - bevel, b], [-a + bevel, b], [-a, b - bevel], [-a, -b + bevel],
  ]
  const c = P(F, cx, cy, cz)
  gb.profile('frame', c.clone().addScaledVector(axis, -halfLength), c.clone().addScaledVector(axis, halfLength), across, F.z, section)
}

export type GlazingPane = readonly [lowerLeft: THREE.Vector3, lowerRight: THREE.Vector3, upperLeft: THREE.Vector3]

function glassPane(gb: GeoBuilder, F: OFrame, x0: number, x1: number, y0: number, y1: number, z: number, panes?: GlazingPane[]): void {
  const a = P(F, x0, y0, z), b = P(F, x1, y0, z)
  const c = P(F, x1, y1, z), d = P(F, x0, y1, z)
  panes?.push([a, b, d])
  // Keep the front face on the site side regardless of the authored direction of the wall.
  if (-F.x.z * F.z.x + F.x.x * F.z.z >= 0) {
    gb.quad('glass', a, b, c, d, [x0, y0, x1, y0, x1, y1, x0, y1])
  } else {
    gb.quad('glass', b, a, d, c, [x1, y0, x0, y0, x0, y1, x1, y1])
  }
}

export function buildOpening(gb: GeoBuilder, f: WallFrame, op: OpeningSpec, elev: number, exterior: boolean, glazing?: GlazingPane[]): void {
  const F = oframe(f, op, elev)
  const w = op.width, y0 = op.sill, y1 = op.head, h = y1 - y0
  const hw = w / 2
  const t = f.t
  const zOuter = exterior ? t / 2 - Math.min(EXTERIOR_FRAME_INSET, t * 0.24) : 0.05
  const fd = exterior ? Math.min(t * 0.72, op.kind === 'slider' ? 0.15 : 0.115) : 0.1
  const zc = zOuter - fd / 2
  const fw = Math.min(op.kind === 'garage' ? 0.08 : exterior ? 0.053 : 0.06, h / 5, w / 5)
  const kind = op.kind
  const frame = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
    if (exterior) frameMember(gb, F, cx, cy, cz, sx, sy, sz)
    else member(gb, 'frame', F, cx, cy, cz, sx, sy, sz)
  }

  if (kind === 'opening') return

  if (kind === 'window' || kind === 'slider') {
    // outer frame
    frame(0, y1 - fw / 2, zc, w, fw, fd)
    frame(0, y0 + fw / 2, zc, w, fw, fd)
    frame(-hw + fw / 2, (y0 + y1) / 2, zc, fw, h - 2 * fw, fd)
    frame(hw - fw / 2, (y0 + y1) / 2, zc, fw, h - 2 * fw, fd)
    const panes = Math.max(1, op.panes ?? (kind === 'slider' ? 2 : 1))
    const innerW = w - 2 * fw
    if (kind === 'slider') {
      // panels slide in two tracks; each panel has its own frame
      const pw = innerW / panes + 0.03
      const trackOffset = Math.min(0.034, fd * 0.24)
      if (exterior) for (const z of [zc - trackOffset, zc + trackOffset]) {
        member(gb, 'trim', F, 0, y0 + fw + 0.006, z, innerW, 0.012, 0.012)
        member(gb, 'trim', F, 0, y1 - fw - 0.006, z, innerW, 0.012, 0.012)
      }
      for (let i = 0; i < panes; i++) {
        const cx = -innerW / 2 + innerW * (i + 0.5) / panes
        const zt = zc + (i % 2 === 0 ? trackOffset : -trackOffset)
        const pfw = Math.min(0.042, pw * 0.2, h * 0.1)
        const py0 = y0 + fw + (exterior ? 0.008 : 0), py1 = y1 - fw - (exterior ? 0.008 : 0)
        const bottomRail = pfw + Math.min(0.028, h * 0.05)
        frame(cx, py1 - pfw / 2, zt, pw, pfw, 0.04)
        frame(cx, py0 + bottomRail / 2, zt, pw, bottomRail, 0.04)
        frame(cx - pw / 2 + pfw / 2, (py0 + bottomRail + py1 - pfw) / 2, zt, pfw, py1 - pfw - py0 - bottomRail, 0.04)
        frame(cx + pw / 2 - pfw / 2, (py0 + bottomRail + py1 - pfw) / 2, zt, pfw, py1 - pfw - py0 - bottomRail, 0.04)
        glassPane(gb, F, cx - pw / 2 + pfw, cx + pw / 2 - pfw, py0 + bottomRail, py1 - pfw, zt, glazing)
        // pull handle on the inner panel edge
        const hx = i % 2 === 0 ? cx + pw / 2 - pfw - 0.02 : cx - pw / 2 + pfw + 0.02
        member(gb, 'blackMetal', F, hx, y0 + 1.0, zt - 0.035, 0.018, 0.32, 0.02)
      }
      // threshold
      frame(0, y0 + 0.01, zc, w, 0.02, fd + 0.04)
    } else {
      for (let i = 1; i < panes; i++) {
        const mx = -innerW / 2 + innerW * i / panes
        frame(mx, (y0 + y1) / 2, zc, 0.045, h - 2 * fw, fd * 0.72)
      }
      let ySplit = -1
      if (op.transom && op.transom > 0.2 && op.transom < h - 0.2) {
        ySplit = y0 + op.transom
        frame(0, ySplit, zc, innerW, 0.045, fd * 0.72)
      }
      for (let i = 0; i < panes; i++) {
        const gx0 = -innerW / 2 + innerW * i / panes + (i > 0 ? 0.0225 : 0)
        const gx1 = -innerW / 2 + innerW * (i + 1) / panes - (i < panes - 1 ? 0.0225 : 0)
        if (ySplit > 0) {
          glassPane(gb, F, gx0, gx1, y0 + fw, ySplit - 0.0225, zc, glazing)
          glassPane(gb, F, gx0, gx1, ySplit + 0.0225, y1 - fw, zc, glazing)
        } else glassPane(gb, F, gx0, gx1, y0 + fw, y1 - fw, zc, glazing)
      }
      if (exterior && y0 > 0.05) {
        // Sloped sill flashing with a folded drip edge, and an interior stool.
        const sill = t / 2
        const a = P(F, -hw - 0.022, y0, sill), b = P(F, hw + 0.022, y0, sill)
        const across = new THREE.Vector3().crossVectors(F.z, F.x)
        const sy = across.y
        const section: V2[] = [
          [0.004 * sy, zOuter - sill - 0.008], [0.015 * sy, zOuter - sill - 0.008],
          [-0.010 * sy, 0.044], [-0.022 * sy, 0.044],
        ]
        if (sy < 0) section.reverse()
        gb.profile('trim', a, b, across, F.z, section)
        member(gb, 'baseboard', F, 0, y0 - 0.012, -t / 2 + 0.01, w + 0.08, 0.024, 0.07)
      }
    }
    return
  }

  if (kind === 'door' || kind === 'pivot') {
    // casing frame
    const casing = (cx: number, cy: number, sx: number, sy: number) => {
      if (exterior) frame(cx, cy, zc, sx, sy, fd)
      else member(gb, 'baseboard', F, cx, cy, zc, sx, sy, fd)
    }
    casing(0, y1 - fw / 2, w, fw)
    const jamb = exterior ? h - fw : h
    casing(-hw + fw / 2, y0 + jamb / 2, fw, jamb)
    casing(hw - fw / 2, y0 + jamb / 2, fw, jamb)
    const lw = w - 2 * fw, lh = h - fw - 0.01
    if (exterior) {
      if (op.glazed) {
        const stile = Math.min(0.09, lw * 0.22), rail = Math.min(0.10, lh * 0.2), base = y0 + 0.01
        for (const x of [-lw / 2 + stile / 2, lw / 2 - stile / 2]) {
          frame(x, base + lh / 2, zc, stile, lh, 0.055)
        }
        for (const y of [base + rail / 2, base + lh - rail / 2]) {
          frame(0, y, zc, lw - stile * 2, rail, 0.055)
        }
        glassPane(gb, F, -lw / 2 + stile, lw / 2 - stile, base + rail, base + lh - rail, zc, glazing)
      } else if (lw < 0.60 || lh < 0.9) {
        member(gb, 'door', F, 0, y0 + lh / 2 + 0.01, zc, lw, lh, 0.05)
      } else {
        const xb = -lw / 2 + 0.12, xe = xb + 0.16
        const base = y0 + 0.01, top = base + lh, botGlass = base + 0.24, topGlass = top - 0.20
        const leaf = (x0: number, x1: number, y0: number, y1: number) =>
          member(gb, 'door', F, (x0 + x1) / 2, (y0 + y1) / 2, zc, x1 - x0, y1 - y0, 0.05)
        leaf(-lw / 2, xb, base, top)
        leaf(xe, lw / 2, base, top)
        leaf(xb, xe, base, botGlass)
        leaf(xb, xe, topGlass, top)
        glassPane(gb, F, xb, xe, botGlass, topGlass, zc, glazing)
      }
      const bx = lw / 2 - 0.12
      member(gb, 'blackMetal', F, bx, y0 + 1.05, zc + 0.075, 0.03, 0.9, 0.03)
      member(gb, 'blackMetal', F, bx, y0 + 0.65, zc + 0.045, 0.02, 0.02, 0.05)
      member(gb, 'blackMetal', F, bx, y0 + 1.45, zc + 0.045, 0.02, 0.02, 0.05)
      member(gb, 'blackMetal', F, bx, y0 + 1.0, zc - 0.045, 0.12, 0.02, 0.02)
      if (op.canopy) member(gb, 'fascia', F, 0, y1 + 0.32, t / 2 + 0.45, w + 0.7, 0.08, 0.95)
    } else {
      const side = op.swing === 'out' ? -1 : 1
      const hinge = op.hinge === 'end' ? -1 : 1
      const hingeX = hinge * (-hw + 0.06)
      const leaf = v3(0.04, lh, lw)
      const c = P(F, hingeX + hinge * 0.02, y0 + lh / 2 + 0.01, zc + side * (fd / 2 + lw / 2))
      // Interior painted leaves share the millwork finish. The exterior
      // entry-door palette can be charcoal or stained timber.
      gb.box('baseboard', c, leaf, F.rotY)
      const hc = P(F, hingeX + hinge * 0.06, y0 + 1.0, zc + side * (fd / 2 + lw - 0.07))
      gb.box('blackMetal', hc, v3(0.06, 0.02, 0.13), F.rotY)
    }
    return
  }

  if (kind === 'garage') {
    frame(0, y1 - fw / 2, zc + 0.02, w + 0.1, fw, 0.06)
    frame(-hw - 0.02, (y0 + y1) / 2, zc + 0.02, fw, h, 0.06)
    frame(hw + 0.02, (y0 + y1) / 2, zc + 0.02, fw, h, 0.06)
    const n = 4
    const ph = (h - fw) / n
    const panelW = w - 0.04, joint = Math.min(0.006, ph / 6)
    const panel = (cx: number, cy: number, sx: number, sy: number) =>
      member(gb, op.garagePanels === 'door' ? 'door' : 'garage', F, cx, cy, zc - 0.02, sx, sy, 0.045)
    if (op.garagePanels === 'door') {
      for (let i = 0; i < n; i++) panel(0, y0 + ph * (i + 0.5), panelW, ph - joint * 2)
      return
    }
    for (let i = 0; i < n - 1; i++) panel(0, y0 + ph * (i + 0.5), panelW, ph - joint * 2)
    // Glazed sectional top leaf, with narrow structural stiles between the lights.
    const rowBottom = y0 + ph * (n - 1) + joint, rowTop = rowBottom + ph - 2 * joint
    const rail = ph * 0.24
    panel(0, rowBottom + rail / 2, panelW, rail)
    panel(0, rowTop - rail / 2, panelW, rail)
    const count = Math.max(1, Math.round(panelW / 1.05))
    const step = panelW / count, stile = Math.min(0.085, step * 0.18)
    for (let i = 0; i <= count; i++) {
      const x = -panelW / 2 + i * step
      const lo = Math.max(-panelW / 2, x - stile / 2), hi = Math.min(panelW / 2, x + stile / 2)
      panel((lo + hi) / 2, (rowBottom + rowTop) / 2, hi - lo, rowTop - rowBottom - rail * 2)
      if (i < count) glassPane(gb, F, hi, x + step - stile / 2, rowBottom + rail, rowTop - rail, zc - 0.02, glazing)
    }
  }
}

/** exterior wall sconce (cube light with up/down glow) */
export function buildSconce(gb: GeoBuilder, pos: THREE.Vector3, rotY: number): void {
  gb.box('blackMetal', pos, v3(0.12, 0.2, 0.12), rotY)
  gb.box('glow', pos.clone().add(v3(0, -0.101, 0)), v3(0.08, 0.004, 0.08), rotY)
  gb.box('glow', pos.clone().add(v3(0, 0.101, 0)), v3(0.08, 0.004, 0.08), rotY)
}
