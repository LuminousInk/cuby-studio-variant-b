import { afterEach, expect, it, vi } from 'vitest'
import { focusAfterRender } from './motion'

afterEach(() => { vi.unstubAllGlobals() })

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
