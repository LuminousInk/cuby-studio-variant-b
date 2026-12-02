import { describe, expect, it, vi } from 'vitest'
import { desktopDpr, detectGpu, pickQuality, QualityGovernor } from './quality'
import type { Quality } from './quality'

const rendererContext = (renderer: string) => ({
  getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }),
  getParameter: () => renderer,
}) as unknown as WebGL2RenderingContext

describe('desktop quality', () => {
  it.each([
    ['ANGLE (Google, Vulkan SwiftShader Device, SwiftShader driver)', 'software', false],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)', 'software', false],
    ['Mesa llvmpipe (LLVM 19)', 'software', false],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 'integrated', false],
    ['ANGLE (Intel, Intel(R) Arc(TM) Graphics Direct3D11)', 'discrete', true],
    ['ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics Direct3D11)', 'discrete', true],
    ['Intel DG2 (Mesa Vulkan)', 'discrete', false],
    ['Intel A350', 'discrete', false],
    ['Intel A570', 'discrete', false],
    ['Intel B570', 'discrete', false],
    ['Intel B580', 'discrete', false],
    ['AMD Radeon(TM) Graphics', 'integrated', false],
    ['ANGLE (Qualcomm, Adreno (TM) X1-85 Direct3D11)', 'integrated', false],
    ['Apple M3', 'integrated', false],
    ['Apple M3 Max', 'discrete', false],
    ['NVIDIA GeForce RTX 4060', 'discrete', false],
    ['AMD Radeon RX 7800 XT', 'discrete', false],
    ['Intel(R) Arc(TM) A770 Graphics', 'discrete', false],
    ['WebKit WebGL', 'unknown', false],
  ] as const)('classifies %s as %s (Arc D3D11: %s)', (renderer, kind, isArcD3D11) => {
    expect(detectGpu(rendererContext(renderer), false, null)).toMatchObject({ kind, renderer, isArcD3D11 })
  })

  it.each([
    ['SwiftShader', false],
    ['WARP', true],
    ['WebKit WebGL', true],
  ] as const)('forces software safety limits for %s', (renderer, majorCaveat) => {
    vi.stubGlobal('window', { innerWidth: 1920, innerHeight: 1080 })
    vi.stubGlobal('location', { search: '?q=high&msaa=4&ao=1&clouds=1&shafts=1&ssr=1' })
    try {
      const gpu = detectGpu(rendererContext(renderer), majorCaveat, 'discrete')
      const q = pickQuality('high', gpu.kind, 'quality')
      expect(gpu.software).toBe(true)
      expect(q).toMatchObject({ tier: 'low', maxDpr: 0.75, grass: 0, ao: false, msaa: 0, aerialPerspective: false })
      expect(desktopDpr(q, 1920, 1080, 2, 1, false)).toBe(0.75)
    } finally { vi.unstubAllGlobals() }
  })

  it.each([['low', 1.2], ['medium', 2.1], ['high', 3.7]] as const)(
    'bounds the %s still drawing buffer at 4K',
    (tier, budget) => {
      const quality = { tier, maxDpr: 2 } as Quality
      const dpr = desktopDpr(quality, 3840, 2160, 1.5, 1, true)
      expect(Math.floor(3840 * dpr) * Math.floor(2160 * dpr) / 1e6).toBeLessThanOrEqual(budget)
      expect(desktopDpr(quality, 3840, 2160, 1.5, 0.6, false)).toBeLessThan(dpr)
    },
  )
})

describe('render governor', () => {
  it('drops three stages on six severe intervals despite fast GPU timings', () => {
    const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext
    const governor = new QualityGovernor(gl)
    let now = 1600
    governor.sample(now, true, 5)
    for (let i = 0; i < 5; i++) expect(governor.sample(now += 92, true, 5, 0, 4)).toBe(false)
    expect(governor.sample(now += 92, true, 5, 0, 4)).toBe(true)
    expect(governor).toMatchObject({ step: 3, fps: 11, measurement: 'Frame interval' })
    for (let i = 0; i < 7; i++) governor.sample(now += 92, true, 5)
    expect(governor.step).toBe(5)
  })

  it.each([[35, 1], [55, 2]])('drops after 20 intervals at %d ms', (ms, stages) => {
    const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext
    const governor = new QualityGovernor(gl)
    for (let i = 0; i < 20; i++) expect(governor.sample(4000 + i * ms, true, 8)).toBe(false)
    expect(governor.sample(4000 + 20 * ms, true, 8)).toBe(true)
    expect(governor.step).toBe(stages)
  })

  it('observes slow frames during warmup or preset lock without adjusting', () => {
    const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext
    const governor = new QualityGovernor(gl)
    for (let now = 100; now <= 1500; now += 100) expect(governor.sample(now, false, 8)).toBe(false)
    expect(governor).toMatchObject({ step: 0, fps: 10 })
    expect(governor.sample(1600, true, 8)).toBe(true)
    expect(governor.step).toBe(3)
  })

  it('uses movement samples to step down and recovers after sustained headroom', () => {
    const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext
    const governor = new QualityGovernor(gl)
    let now = 2000
    const frame = (ms: number, count: number) => {
      for (let i = 0; i < count; i++) governor.sample(now += ms, true, 3)
    }
    frame(16, 40)
    frame(100, 3)
    frame(16, 40)
    expect(governor.step).toBe(0)
    frame(35, 58)
    expect(governor.step).toBe(1)
    frame(12, 300)
    expect(governor.step).toBe(1)
    frame(12, 600)
    expect(governor.step).toBe(0)
  })

  it('retains evidence across short gestures and ignores the idle time between them', () => {
    const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext
    const governor = new QualityGovernor(gl)
    let now = 4000
    for (let gesture = 0; gesture < 5; gesture++) {
      for (let i = 0; i < 7; i++) governor.sample(now += 35, true, 3)
      governor.pause()
      now += 250
    }
    expect(governor.step).toBe(1)

    governor.reset()
    for (let gesture = 0; gesture < 5; gesture++) {
      for (let i = 0; i < 7; i++) governor.sample(now += 35, true, 3)
      governor.pause()
      now += 2600
    }
    expect(governor.step).toBe(1)
  })

  it('raises the initial moving budget by one step when integrated graphics has sustained headroom', () => {
    const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext
    const governor = new QualityGovernor(gl)
    for (let now = 2000; now < 20_000; now += 16) governor.sample(now, true, 4, -1)
    expect(governor.step).toBe(-1)
    for (let now = 20_000; now < 24_000; now += 35) governor.sample(now, true, 4, -1)
    expect(governor.step).toBeGreaterThanOrEqual(0)
  })
})
