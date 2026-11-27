export interface Quality {
  tier: 'low' | 'medium' | 'high'
  maxDpr: number
  shadowSize: number
  ao: boolean
  aoHalfRes: boolean
  aoQuality: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'
  smaa: boolean
  /** MSAA samples for the scene render (0 = off, SMAA then handles edges) */
  msaa: number
  /** per-room light capture cube size (0 = off) */
  probe: number
  /** Environment cubemap face size and depth-based atmospheric scattering. */
  skyProbe: number
  aerialPerspective: boolean
  /** lawn blade clumps */
  grass: number
  /** forest ring trees */
  forest: number
  /** texture anisotropy */
  aniso: number
}

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && (('ontouchstart' in window) || navigator.maxTouchPoints > 1) && matchMedia('(pointer: coarse)').matches
}

export function pickQuality(forced?: string | null): Quality {
  const touch = isTouchDevice()
  const small = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 600
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  let tier: Quality['tier'] = touch || small ? 'medium' : 'high'
  if (mem <= 3) tier = 'low'
  if (forced === 'low' || forced === 'medium' || forced === 'high') tier = forced
  // look-dev / debugging overrides: ?msaa=0&probe=0&ao=0
  const qp = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
  const tune = (qq: Quality): Quality => {
    const n = (k: string) => (qp?.get(k) != null ? Number(qp.get(k)) : null)
    return { ...qq, msaa: n('msaa') ?? qq.msaa, probe: n('probe') ?? qq.probe, ao: n('ao') != null ? n('ao') === 1 : qq.ao }
  }
  return tune(tierConfig(tier))
}

function tierConfig(tier: Quality['tier']): Quality {
  switch (tier) {
    case 'high': return { tier, maxDpr: 2, shadowSize: 4096, ao: true, aoHalfRes: false, aoQuality: 'Medium', smaa: true, msaa: 4, probe: 128, skyProbe: 128, aerialPerspective: true, grass: 70000, forest: 1, aniso: 8 }
    case 'medium': return { tier, maxDpr: 1.5, shadowSize: 2048, ao: true, aoHalfRes: true, aoQuality: 'Low', smaa: true, msaa: 4, probe: 64, skyProbe: 64, aerialPerspective: true, grass: 16000, forest: 0.55, aniso: 4 }
    default: return { tier, maxDpr: 1.25, shadowSize: 1024, ao: false, aoHalfRes: true, aoQuality: 'Performance', smaa: true, msaa: 0, probe: 32, skyProbe: 64, aerialPerspective: false, grass: 7500, forest: 0.3, aniso: 2 }
  }
}
