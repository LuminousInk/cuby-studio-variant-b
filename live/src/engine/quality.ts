export type GpuClass = 'software' | 'integrated' | 'discrete' | 'unknown'
export type QualityMode = 'auto' | 'performance' | 'balanced' | 'quality'

export const QUALITY_MODES: readonly QualityMode[] = ['auto', 'performance', 'balanced', 'quality']
const QUALITY_STORAGE = 'cuby-graphics-quality'
const ARC_RENDERER = /\barc\b|\bdg2\b|\ba[357]\d0\b|\bb5[78]0\b/i

export function qualityModeFromQuery(): QualityMode | null {
  const query = new URLSearchParams(location.search)
  const value = query.get('quality') ?? query.get('q')
  switch (value) {
    case 'low': return 'performance'
    case 'medium': return 'balanced'
    case 'high': return 'quality'
    default: return QUALITY_MODES.find((mode) => mode === value) ?? null
  }
}

export function readQualityMode(): QualityMode {
  const override = qualityModeFromQuery()
  if (override) return override
  let saved: string | null = null
  try { saved = localStorage.getItem(QUALITY_STORAGE) } catch { /* storage may be blocked in an embed */ }
  return QUALITY_MODES.find((mode) => mode === saved) ?? 'auto'
}

export function saveQualityMode(mode: QualityMode): void {
  try { localStorage.setItem(QUALITY_STORAGE, mode) } catch { /* keep the selection for this session */ }
}

export function classifyGpu(renderer: string): GpuClass {
  if (/swiftshader|llvmpipe|softpipe|microsoft basic render|\bwarp\b|software rasterizer/i.test(renderer)) return 'software'
  if (ARC_RENDERER.test(renderer) || /\b(?:geforce|quadro|rtx|gtx)\b|radeon\s+(?:rx|pro)\b|apple\s+m\d+\s+(?:pro|max|ultra)\b/i.test(renderer)) return 'discrete'
  if (/\bintel\b.*(?:uhd|iris|\bxe\b|hd graphics)|radeon(?:\s*\(tm\))?\s+graphics|radeon.*vega|adreno|apple\s+m\d+\b/i.test(renderer)) return 'integrated'
  return 'unknown'
}

export function detectGpu(gl: WebGL2RenderingContext, majorCaveat: boolean, override: string | null) {
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const renderer = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : ''
  const actual = majorCaveat ? 'software' : classifyGpu(renderer)
  const kind = actual !== 'software' && (override === 'integrated' || override === 'discrete' || override === 'software') ? override : actual
  return { kind, renderer, software: kind === 'software', isArc: ARC_RENDERER.test(renderer), isArcD3D11: /\barc\b.*(?:d3d11|direct3d11)/i.test(renderer) }
}

export function desktopDpr(q: Quality, width: number, height: number, deviceDpr: number, scale: number,
  still: boolean, movingMediumPixels = 1_450_000): number {
  const pixels = q.tier === 'high' ? 3_700_000 : q.tier === 'low' ? 1_200_000 : still ? 2_100_000 : movingMediumPixels
  return Math.min(deviceDpr, q.maxDpr, Math.sqrt(pixels / (width * height))) * scale
}

function median(samples: number[]): number {
  samples.sort((a, b) => a - b)
  return (samples[samples.length >> 1] + samples[(samples.length - 1) >> 1]) / 2
}

/** Adapt to active frames. Asynchronous query results never block rendering. */
export class QualityGovernor {
  step = 0
  fps = 0
  readonly targetFps = 60
  measurement: 'GPU timer' | 'Frame interval' | null = null
  private extension: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null
  private readonly queries: WebGLQuery[] = []
  private readonly gpuSamples: number[] = []
  private readonly frameSamples: number[] = []
  private readonly recentIntervals: number[] = []
  private lastFrame = 0
  private lastActiveFrame = 0
  private changedAt = 0
  private slow = 0
  private fast = 0

  constructor(private readonly gl: WebGL2RenderingContext) { this.restore() }

  restore(): void {
    this.reset()
    this.extension = this.gl.getExtension('EXT_disjoint_timer_query_webgl2')
  }

  begin(): WebGLQuery | null {
    const ext = this.extension
    if (!ext) return null
    const gl = this.gl
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      for (const query of this.queries.splice(0)) gl.deleteQuery(query)
      this.gpuSamples.length = 0
    }
    while (this.queries.length && gl.getQueryParameter(this.queries[0], gl.QUERY_RESULT_AVAILABLE)) {
      const query = this.queries.shift()!
      this.gpuSamples.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(query)
    }
    if (this.queries.length >= 4) return null
    const query = gl.createQuery()
    if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
    return query
  }

  end(query: WebGLQuery | null): void {
    if (!query || !this.extension) return
    this.gl.endQuery(this.extension.TIME_ELAPSED_EXT)
    this.queries.push(query)
  }

  sample(now: number, allowAdjustment: boolean, maxStep: number, minStep = 0, measuredGpu?: number): boolean {
    if (now - this.lastActiveFrame > 2500 && !this.lastFrame) {
      this.slow = this.fast = 0
      this.frameSamples.length = 0
      this.recentIntervals.length = 0
    }
    if (this.lastFrame) {
      const dt = now - this.lastFrame
      this.frameSamples.push(dt)
      this.recentIntervals.push(dt)
      if (this.recentIntervals.length > 20) this.recentIntervals.shift()
    }
    if (measuredGpu !== undefined) this.gpuSamples.push(measuredGpu)
    this.lastFrame = this.lastActiveFrame = now
    if (allowAdjustment && this.step < maxStep && this.recentIntervals.length >= 6) {
      const severe = median(this.recentIntervals.slice(-6))
      if (severe > 80) return this.drop(now, severe, 3, maxStep)
      if (now - this.changedAt >= 3000 && this.recentIntervals.length === 20) {
        const slow = median(this.recentIntervals.slice())
        if (slow > 33) return this.drop(now, slow, slow > 50 ? 2 : 1, maxStep)
      }
    }
    if (this.frameSamples.length < 12) return false
    const frameMs = median(this.frameSamples)
    const timed = this.gpuSamples.length >= 6
    this.measurement = timed ? 'GPU timer' : 'Frame interval'
    const gpuMs = timed ? median(this.gpuSamples) : frameMs
    this.fps = Math.round(1000 / frameMs)
    this.frameSamples.length = this.gpuSamples.length = 0
    this.slow = gpuMs > 1000 / this.targetFps + 2.5 ? this.slow + 1 : 0
    const headroom = timed ? gpuMs < 12 && frameMs < 19 : frameMs < 17.5
    this.fast = headroom ? this.fast + 1 : 0
    if (!allowAdjustment || now - this.changedAt < 3000) return false
    const before = this.step
    if ((this.slow >= 3 || (this.slow >= 2 && gpuMs > 30)) && before < maxStep) this.step++
    else if (this.fast >= 8 && before > minStep && now - this.changedAt >= 9000) this.step--
    if (before === this.step) return false
    this.changedAt = now
    this.reset()
    return true
  }

  private drop(now: number, frameMs: number, stages: number, maxStep: number): true {
    this.step = Math.min(this.step + stages, maxStep)
    this.changedAt = now
    this.fps = Math.round(1000 / frameMs)
    this.measurement = 'Frame interval'
    this.reset()
    return true
  }

  /** Exclude idle time while retaining recent active frame intervals. */
  pause(): void {
    this.lastFrame = 0
    this.gpuSamples.length = 0
    while (this.queries.length) this.gl.deleteQuery(this.queries.pop()!)
  }

  reset(): void {
    this.pause()
    this.lastActiveFrame = this.slow = this.fast = 0
    this.frameSamples.length = this.recentIntervals.length = 0
  }
}

export interface Quality {
  desktop: boolean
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

export function pickQuality(forced?: string | null, gpu: GpuClass = 'unknown', mode: QualityMode = 'auto', useQuery = true): Quality {
  const desktop = !isTouchDevice() && Math.min(window.innerWidth, window.innerHeight) >= 600
  if (gpu === 'software') return { ...tierConfig('low'), desktop, maxDpr: 0.75, grass: 0 }
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  const query = new URLSearchParams(location.search)
  const override = useQuery ? query.get('quality') ?? forced ?? query.get('q') : forced
  const requested = ({ performance: 'low', balanced: 'medium', quality: 'high', low: 'low', medium: 'medium', high: 'high' } as const)
  const preset = Object.entries(requested).find(([name]) => name === (override ?? mode))?.[1]
  const automatic = desktop ? gpu === 'discrete' ? 'high' : 'medium'
    : mem <= 3 ? 'low' : 'medium'
  const q = tierConfig(preset ?? automatic)
  return {
    ...q, desktop,
    msaa: query.has('msaa') ? Number(query.get('msaa')) : desktop && q.tier !== 'high' ? 0 : q.msaa,
    probe: query.has('probe') ? Number(query.get('probe')) : q.probe,
    ao: q.ao && (!query.has('ao') || query.get('ao') === '1'),
  }
}

function tierConfig(tier: Quality['tier']): Omit<Quality, 'desktop'> {
  switch (tier) {
    case 'high': return { tier, maxDpr: 2, shadowSize: 4096, ao: true, aoHalfRes: false, aoQuality: 'Medium', smaa: true, msaa: 4, probe: 128, skyProbe: 128, aerialPerspective: true, grass: 70000, forest: 1, aniso: 8 }
    case 'medium': return { tier, maxDpr: 1.5, shadowSize: 2048, ao: true, aoHalfRes: true, aoQuality: 'Low', smaa: true, msaa: 4, probe: 64, skyProbe: 64, aerialPerspective: true, grass: 16000, forest: 0.55, aniso: 4 }
    default: return { tier, maxDpr: 1.25, shadowSize: 1024, ao: false, aoHalfRes: true, aoQuality: 'Performance', smaa: true, msaa: 0, probe: 32, skyProbe: 64, aerialPerspective: false, grass: 7500, forest: 0.3, aniso: 2 }
  }
}
