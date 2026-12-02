import { describe, expect, it } from 'vitest'
import { classifyGpu, desktopDpr, QualityGovernor } from './quality'
import type { Quality } from './quality'

describe('desktop quality', () => {
  it.each([
    ['ANGLE (Google, Vulkan SwiftShader Device, SwiftShader driver)', 'software'],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)', 'software'],
    ['Mesa llvmpipe (LLVM 19)', 'software'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 'integrated'],
    ['ANGLE (Intel, Intel(R) Arc(TM) Graphics Direct3D11)', 'integrated'],
    ['AMD Radeon(TM) Graphics', 'integrated'],
    ['ANGLE (Qualcomm, Adreno (TM) X1-85 Direct3D11)', 'integrated'],
    ['Apple M3', 'integrated'],
    ['Apple M3 Max', 'discrete'],
    ['NVIDIA GeForce RTX 4060', 'discrete'],
    ['AMD Radeon RX 7800 XT', 'discrete'],
    ['Intel(R) Arc(TM) A770 Graphics', 'discrete'],
    ['WebKit WebGL', 'unknown'],
  ])('classifies %s as %s', (renderer, expected) => {
    expect(classifyGpu(renderer)).toBe(expected)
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
