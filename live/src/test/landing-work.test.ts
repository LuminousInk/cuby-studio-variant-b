import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runSlices } from '../engine/sceneWork'
import { LandingWork } from '../ui/landingWork'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
  vi.stubGlobal('requestIdleCallback', undefined)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('landing scene preparation', () => {
  it('waits for image decode and a quiet period after the last navigation input', async () => {
    const work = new LandingWork(false)
    const resume = vi.fn()
    const job = work.next(new AbortController().signal).then(resume)
    await vi.advanceTimersByTimeAsync(5000)
    expect(resume).not.toHaveBeenCalled()
    work.decoded()
    await vi.advanceTimersByTimeAsync(900)
    work.activity()
    work.decoded()
    await vi.advanceTimersByTimeAsync(1200)
    expect(resume).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(16)
    await job
    expect(resume).toHaveBeenCalledWith(6)
  })

  it('cancels queued idle work while a drag is held and waits again after release', async () => {
    const work = new LandingWork(false)
    const resume = vi.fn()
    const cancel = vi.fn()
    let callback: IdleRequestCallback
    vi.stubGlobal('requestIdleCallback', vi.fn((next: IdleRequestCallback) => { callback = next; return 1 }))
    vi.stubGlobal('cancelIdleCallback', cancel)
    work.decoded()
    const job = work.next(new AbortController().signal).then(resume)
    await vi.advanceTimersByTimeAsync(1200)
    work.pointer(true)
    expect(cancel).toHaveBeenCalledWith(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(resume).not.toHaveBeenCalled()
    work.pointer(false)
    await vi.advanceTimersByTimeAsync(1200)
    callback!({ didTimeout: false, timeRemaining: () => 1 })
    await Promise.resolve()
    expect(resume).not.toHaveBeenCalled()
    callback!({ didTimeout: false, timeRemaining: () => 10 })
    await job
    expect(resume).toHaveBeenCalledWith(6)
  })

  it('promotes shared and current home work on Explore and drops a superseded home', async () => {
    const work = new LandingWork(false)
    const firstHome = new AbortController()
    const currentHome = new AbortController()
    const shared = new AbortController()
    const sharedSlice = work.next(shared.signal)
    const oldSlice = work.next(firstHome.signal)
    work.pointer(true)
    firstHome.abort()
    const newSlice = work.next(currentHome.signal)
    work.explore()
    await vi.advanceTimersByTimeAsync(0)
    expect(await Promise.all([sharedSlice, oldSlice, newSlice])).toEqual([6, 0, 6])
    expect(work.background).toBe(false)
  })

  it('releases a partially built home when switching between geometry slices', async () => {
    const closed = vi.fn()
    const build = function* () {
      try {
        yield
        throw new Error('stale build resumed')
      } finally {
        closed()
      }
    }
    const now = vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValueOnce(8)
    try {
      const resume = vi.fn().mockResolvedValueOnce(6).mockResolvedValue(0)
      expect(await runSlices(build(), resume)).toBeUndefined()
      expect(closed).toHaveBeenCalledOnce()
    } finally {
      now.mockRestore()
    }
  })
})
