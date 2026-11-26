// Frozen copy of landscape/terrain.ts makeGround (+ its noise), so the layout lint does not depend on terrain.ts edits.
import * as THREE from 'three'
import type { SiteSpec } from '../../model/spec'

// ---------------------------------------------------------------------------------------------
// ground height: smooth mounds + gentle long-wavelength undulation
// ---------------------------------------------------------------------------------------------

function vnoise(x: number, z: number): number {
  // cheap smooth value noise from sines (deterministic, no tables)
  return (Math.sin(x * 0.11 + Math.sin(z * 0.07) * 1.7) * Math.cos(z * 0.09 + Math.sin(x * 0.05) * 1.3)) * 0.5 +
    Math.sin(x * 0.031 + z * 0.027) * 0.5
}

type GroundFn = (x: number, z: number) => number

export function makeGround(site: SiteSpec): GroundFn {
  const mounds = site.mounds ?? []
  return (x: number, z: number) => {
    let h = 0
    for (const m of mounds) {
      const rot = THREE.MathUtils.degToRad(m.rot ?? 0)
      const dx = x - m.x, dz = z - m.z
      const lx = dx * Math.cos(rot) + dz * Math.sin(rot), lz = -dx * Math.sin(rot) + dz * Math.cos(rot)
      const r = Math.sqrt((lx / m.rx) ** 2 + (lz / m.rz) ** 2)
      if (r < 1) {
        const k = 0.5 + 0.5 * Math.cos(Math.PI * r) // smooth cosine bump
        h = Math.max(h, m.h * k * k * (3 - 2 * k))
      }
    }
    const d = Math.hypot(x, z)
    const far = THREE.MathUtils.smoothstep(d, 22, 60)
    return h + vnoise(x, z) * (0.12 + far * 0.9)
  }
}

// ---------------------------------------------------------------------------------------------
// lawn material: two-scale texture blend to kill tiling + colour variation
// ---------------------------------------------------------------------------------------------
