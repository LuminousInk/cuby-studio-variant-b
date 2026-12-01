import { afterEach, expect, it, vi } from 'vitest'
import { chromeIdleMs, watchChromeIdle } from './idleChrome'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('fades after four quiet seconds and restarts on movement, touch and keyboard input', () => {
  vi.useFakeTimers()
  const viewport = new EventTarget()
  vi.stubGlobal('window', viewport)
  const change = vi.fn()
  const stop = watchChromeIdle(change)

  vi.advanceTimersByTime(chromeIdleMs - 1)
  viewport.dispatchEvent(new Event('pointermove'))
  vi.advanceTimersByTime(chromeIdleMs - 1)
  expect(change).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(change).toHaveBeenLastCalledWith(true)

  for (const type of ['pointerdown', 'keydown']) {
    viewport.dispatchEvent(new Event(type))
    expect(change).toHaveBeenLastCalledWith(false)
    vi.advanceTimersByTime(chromeIdleMs)
    expect(change).toHaveBeenLastCalledWith(true)
  }

  stop()
  change.mockClear()
  viewport.dispatchEvent(new Event('pointermove'))
  vi.advanceTimersByTime(chromeIdleMs)
  expect(change).not.toHaveBeenCalled()
})
