import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { duration, ease, focusAfterRender, spring } from './motion'

afterEach(() => { vi.unstubAllGlobals() })

it('keeps the selection spring critically damped and starts without inherited velocity', () => {
  expect(spring.damping).toBe(2 * Math.sqrt(spring.stiffness * spring.mass))
  expect(spring.velocity).toBe(0)
})

it('keeps CSS and Motion timing in sync', () => {
  const css = readFileSync(new URL('./luxury.css', import.meta.url), 'utf8')
  for (const [key, ms] of Object.entries(duration)) expect(css).toContain(`--dur-${key}: ${ms}ms;`)
  for (const [key, curve] of Object.entries({ out: ease.out, 'in-out': ease.inOut, sheet: ease.sheet })) {
    const values = css.match(new RegExp(`--ease-${key}: cubic-bezier\\(([^)]+)\\)`))?.[1].split(',').map(Number)
    expect(values).toEqual(curve)
    expect(curve[1]).toBeGreaterThanOrEqual(0)
    expect(curve[3]).toBeLessThanOrEqual(1)
  }
})

it('does not request focus from an embedded viewer after the user gesture expires', () => {
  const focus = vi.fn()
  const trigger = { focus } as unknown as HTMLElement
  vi.stubGlobal('window', { self: {}, top: {} })
  vi.stubGlobal('navigator', { userActivation: { isActive: false } })
  focusAfterRender(trigger)
  expect(focus).not.toHaveBeenCalled()

  vi.stubGlobal('navigator', { userActivation: { isActive: true } })
  focusAfterRender(trigger)
  expect(focus).toHaveBeenCalledWith({ preventScroll: true })
})

it('restores focus after asynchronous work in a top-level page', () => {
  const focus = vi.fn()
  const page = {}
  vi.stubGlobal('window', { self: page, top: page })
  vi.stubGlobal('navigator', { userActivation: { isActive: false } })

  focusAfterRender({ focus } as unknown as HTMLElement)

  expect(focus).toHaveBeenCalledWith({ preventScroll: true })
})
