import type { WebGLRenderer } from 'three'

export const PERF_STAGES = ['Scene', 'AO', 'Post', 'Shadow refresh', 'Sky capture'] as const
type Stage = typeof PERF_STAGES[number]
type StageQuery = { stage: Stage; query: WebGLQuery }

export class PerformanceReport {
  enabled = false
  private readonly gl: WebGL2RenderingContext
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null
  private readonly waiting: StageQuery[][] = []
  private current: StageQuery[] | null = null
  private running: Stage | null = null
  private recording = false
  private autoReset = true
  private readonly samples: number[] = []
  private gpuMs: Partial<Record<Stage, number>> = {}
  private gpuSample: number | undefined
  private calls = 0
  private triangles = 0

  constructor(private readonly renderer: WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return
    this.enabled = enabled
    if (enabled) this.restore()
    else this.clearGpu()
  }

  restore(): void {
    this.clearGpu()
    this.ext = this.enabled ? this.gl.getExtension('EXT_disjoint_timer_query_webgl2') : null
  }

  startFrame(now: number, previous: number): void {
    if (!this.enabled) return
    this.recording = true
    if (previous && now > previous) {
      this.samples.push(now - previous)
      if (this.samples.length > 120) this.samples.shift()
    }
    this.poll()
    this.current = this.ext && this.waiting.length < 5 ? [] : null
    this.autoReset = this.renderer.info.autoReset
    this.renderer.info.autoReset = false
    this.renderer.info.reset()
  }

  endFrame(): void {
    if (!this.recording) return
    this.recording = false
    const { calls, triangles } = this.renderer.info.render
    this.calls = calls
    this.triangles = triangles
    this.renderer.info.autoReset = this.autoReset
    if (this.current?.length) this.waiting.push(this.current)
    this.current = null
  }

  time<T>(stage: Stage, draw: () => T): T {
    if (!this.current || !this.ext || this.running === stage) return draw()
    const previous = this.running
    this.stop()
    this.start(stage)
    try { return draw() }
    finally {
      this.stop()
      if (previous) this.start(previous)
    }
  }

  private start(stage: Stage): void {
    const query = this.gl.createQuery()
    if (!query) return
    this.gl.beginQuery(this.ext!.TIME_ELAPSED_EXT, query)
    this.current!.push({ stage, query })
    this.running = stage
  }

  private stop(): void {
    if (!this.running) return
    this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT)
    this.running = null
  }

  private poll(): void {
    if (!this.ext) return
    const gl = this.gl
    if (gl.getParameter(this.ext.GPU_DISJOINT_EXT)) { this.clearGpu(); return }
    while (this.waiting.length && this.waiting[0].every(({ query }) => gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE))) {
      const totals: Partial<Record<Stage, number>> = {}
      for (const { stage, query } of this.waiting.shift()!) {
        totals[stage] = (totals[stage] ?? 0) + gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
        gl.deleteQuery(query)
      }
      Object.assign(this.gpuMs, totals)
      if (totals.Scene !== undefined) this.gpuSample = Object.values(totals).reduce((sum, ms) => sum + ms, 0)
    }
  }

  clearGpu(): void {
    for (const frame of this.waiting.splice(0)) {
      for (const { query } of frame) this.gl.deleteQuery(query)
    }
    this.gpuMs = {}
    this.gpuSample = undefined
  }

  takeGpuSample(): number | undefined {
    const sample = this.gpuSample
    this.gpuSample = undefined
    return sample
  }

  snapshot() {
    this.poll()
    const frames = [...this.samples].sort((a, b) => a - b)
    const percentile = (p: number) => frames[Math.ceil(p * frames.length) - 1] ?? null
    return {
      frameSamples: frames.length, p50: percentile(0.50), p95: percentile(0.95),
      gpuAvailable: this.ext !== null, gpuMs: { ...this.gpuMs },
      calls: this.calls, triangles: this.triangles,
      megapixels: this.gl.drawingBufferWidth * this.gl.drawingBufferHeight / 1_000_000,
    }
  }
}
