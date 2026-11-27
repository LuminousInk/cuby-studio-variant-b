import * as THREE from 'three'
import type { OpeningSpec } from '../model/spec'
import { GeoBuilder, v3 } from './geo'
import type { WallFrame } from './walls'

// Windows, sliders, doors and garage doors placed in wall openings.
// Local opening frame: X along the wall (a->b), Y up, Z toward the outside (or wall left for partitions).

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

function glassPane(gb: GeoBuilder, F: OFrame, x0: number, x1: number, y0: number, y1: number, z: number): void {
  gb.quad('glass', P(F, x0, y0, z), P(F, x1, y0, z), P(F, x1, y1, z), P(F, x0, y1, z), [x0, y0, x1, y0, x1, y1, x0, y1])
}

export function buildOpening(gb: GeoBuilder, f: WallFrame, op: OpeningSpec, elev: number, exterior: boolean): void {
  const F = oframe(f, op, elev)
  const w = op.width, y0 = op.sill, y1 = op.head, h = y1 - y0
  const hw = w / 2
  const t = f.t
  // frame plane: recessed 4 cm from the outside face on exterior walls, centred on partitions
  const zOuter = exterior ? t / 2 - 0.035 : 0.05
  const fd = exterior ? 0.11 : 0.1 // frame depth
  const zc = zOuter - fd / 2
  const fw = op.kind === 'garage' ? 0.08 : 0.06 // frame face width
  const kind = op.kind

  if (kind === 'opening') return

  if (kind === 'window' || kind === 'slider') {
    // outer frame
    member(gb, 'frame', F, 0, y1 - fw / 2, zc, w, fw, fd)
    member(gb, 'frame', F, 0, y0 + fw / 2, zc, w, fw, fd)
    member(gb, 'frame', F, -hw + fw / 2, (y0 + y1) / 2, zc, fw, h, fd)
    member(gb, 'frame', F, hw - fw / 2, (y0 + y1) / 2, zc, fw, h, fd)
    const panes = Math.max(1, op.panes ?? (kind === 'slider' ? 2 : 1))
    const innerW = w - 2 * fw
    if (kind === 'slider') {
      // panels slide in two tracks; each panel has its own frame
      const pw = innerW / panes + 0.03
      for (let i = 0; i < panes; i++) {
        const cx = -innerW / 2 + innerW * (i + 0.5) / panes
        const zt = zc + (i % 2 === 0 ? 0.025 : -0.025)
        const pfw = 0.05
        const py0 = y0 + fw, py1 = y1 - fw
        member(gb, 'frame', F, cx, py1 - pfw / 2, zt, pw, pfw, 0.04)
        member(gb, 'frame', F, cx, py0 + pfw / 2 + 0.03, zt, pw, pfw + 0.06, 0.04)
        member(gb, 'frame', F, cx - pw / 2 + pfw / 2, (py0 + py1) / 2, zt, pfw, py1 - py0, 0.04)
        member(gb, 'frame', F, cx + pw / 2 - pfw / 2, (py0 + py1) / 2, zt, pfw, py1 - py0, 0.04)
        glassPane(gb, F, cx - pw / 2 + pfw, cx + pw / 2 - pfw, py0 + pfw + 0.06, py1 - pfw, zt)
        // pull handle on the inner panel edge
        const hx = i % 2 === 0 ? cx + pw / 2 - pfw - 0.02 : cx - pw / 2 + pfw + 0.02
        member(gb, 'blackMetal', F, hx, y0 + 1.0, zt - 0.035, 0.018, 0.32, 0.02)
      }
      // threshold
      member(gb, 'frame', F, 0, y0 + 0.01, zc, w, 0.02, fd + 0.04)
    } else {
      for (let i = 1; i < panes; i++) {
        const mx = -innerW / 2 + innerW * i / panes
        member(gb, 'frame', F, mx, (y0 + y1) / 2, zc, 0.045, h - 2 * fw, fd * 0.8)
      }
      let ySplit = -1
      if (op.transom && op.transom > 0.2 && op.transom < h - 0.2) {
        ySplit = y0 + op.transom
        member(gb, 'frame', F, 0, ySplit, zc, innerW, 0.045, fd * 0.8)
      }
      for (let i = 0; i < panes; i++) {
        const gx0 = -innerW / 2 + innerW * i / panes + (i > 0 ? 0.0225 : 0)
        const gx1 = -innerW / 2 + innerW * (i + 1) / panes - (i < panes - 1 ? 0.0225 : 0)
        if (ySplit > 0) {
          glassPane(gb, F, gx0, gx1, y0 + fw, ySplit - 0.0225, zc)
          glassPane(gb, F, gx0, gx1, ySplit + 0.0225, y1 - fw, zc)
        } else glassPane(gb, F, gx0, gx1, y0 + fw, y1 - fw, zc)
      }
      if (exterior && y0 > 0.05) {
        // exterior sill flashing + interior stool
        member(gb, 'frame', F, 0, y0 - 0.012, t / 2 + 0.005, w + 0.05, 0.024, 0.09)
        member(gb, 'baseboard', F, 0, y0 - 0.012, -t / 2 + 0.01, w + 0.08, 0.024, 0.07)
      }
    }
    return
  }

  if (kind === 'door' || kind === 'pivot') {
    // casing frame
    member(gb, exterior ? 'frame' : 'baseboard', F, 0, y1 - 0.03, zc, w, 0.06, fd)
    member(gb, exterior ? 'frame' : 'baseboard', F, -hw + 0.03, (y0 + y1) / 2, zc, 0.06, h, fd)
    member(gb, exterior ? 'frame' : 'baseboard', F, hw - 0.03, (y0 + y1) / 2, zc, 0.06, h, fd)
    const lw = w - 0.12, lh = h - 0.07
    if (exterior) {
      if (op.glazed) {
        const stile = 0.09, rail = 0.10, base = y0 + 0.01
        for (const x of [-lw / 2 + stile / 2, lw / 2 - stile / 2]) {
          member(gb, 'frame', F, x, base + lh / 2, zc, stile, lh, 0.055)
        }
        for (const y of [base + rail / 2, base + lh - rail / 2]) {
          member(gb, 'frame', F, 0, y, zc, lw - stile * 2, rail, 0.055)
        }
        glassPane(gb, F, -lw / 2 + stile, lw / 2 - stile, base + rail, base + lh - rail, zc)
      } else {
        member(gb, 'door', F, 0, y0 + lh / 2 + 0.01, zc, lw, lh, 0.05)
        glassPane(gb, F, -lw / 2 + 0.12, -lw / 2 + 0.28, y0 + 0.25, y0 + lh - 0.2, zc + 0.026)
        glassPane(gb, F, -lw / 2 + 0.12, -lw / 2 + 0.28, y0 + 0.25, y0 + lh - 0.2, zc - 0.026)
      }
      const bx = lw / 2 - 0.12
      member(gb, 'blackMetal', F, bx, y0 + 1.05, zc + 0.075, 0.03, 0.9, 0.03)
      member(gb, 'blackMetal', F, bx, y0 + 0.65, zc + 0.045, 0.02, 0.02, 0.05)
      member(gb, 'blackMetal', F, bx, y0 + 1.45, zc + 0.045, 0.02, 0.02, 0.05)
      member(gb, 'blackMetal', F, bx, y0 + 1.0, zc - 0.045, 0.12, 0.02, 0.02)
      if (op.canopy) member(gb, 'fascia', F, 0, y1 + 0.32, t / 2 + 0.45, w + 0.7, 0.08, 0.95)
    } else {
      // interior door: leaf swung open 90 degrees against the wall on the +z side, hinge at -x
      const hingeX = -hw + 0.06
      const leaf = v3(0.04, lh, lw)
      const c = P(F, hingeX + 0.02, y0 + lh / 2 + 0.01, zc + fd / 2 + lw / 2)
      gb.box('door', c, leaf, F.rotY)
      // lever handle
      const hc = P(F, hingeX + 0.06, y0 + 1.0, zc + fd / 2 + lw - 0.07)
      gb.box('blackMetal', hc, v3(0.06, 0.02, 0.13), F.rotY)
    }
    return
  }

  if (kind === 'garage') {
    member(gb, 'frame', F, 0, y1 - fw / 2, zc + 0.02, w + 0.1, fw, 0.06)
    member(gb, 'frame', F, -hw - 0.02, (y0 + y1) / 2, zc + 0.02, fw, h, 0.06)
    member(gb, 'frame', F, hw + 0.02, (y0 + y1) / 2, zc + 0.02, fw, h, 0.06)
    const n = 4
    const ph = (h - fw) / n
    for (let i = 0; i < n; i++) {
      member(gb, 'garage', F, 0, y0 + ph * (i + 0.5), zc - 0.02, w - 0.04, ph - 0.012, 0.045)
    }
    // a glazed top row
    glassPane(gb, F, -hw + 0.15, hw - 0.15, y0 + ph * (n - 1) + 0.12, y0 + ph * n - 0.12, zc + 0.004)
  }
}

/** exterior wall sconce (cube light with up/down glow) */
export function buildSconce(gb: GeoBuilder, pos: THREE.Vector3, rotY: number): void {
  gb.box('blackMetal', pos, v3(0.12, 0.2, 0.12), rotY)
  gb.box('glow', pos.clone().add(v3(0, -0.101, 0)), v3(0.08, 0.004, 0.08), rotY)
  gb.box('glow', pos.clone().add(v3(0, 0.101, 0)), v3(0.08, 0.004, 0.08), rotY)
}
