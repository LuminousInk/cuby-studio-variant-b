const QUIET_MS = 1200
const SLICE_MS = 6

/** Gates scene work while the carousel owns input, then promotes it on Explore. */
export class LandingWork {
  private quietUntil = Infinity
  private pointerHeld = false
  private readonly pending = new Set<() => void>()

  constructor(private foreground: boolean) {}

  get background(): boolean { return !this.foreground }

  decoded(): void {
    if (this.quietUntil !== Infinity) return
    this.quietUntil = performance.now() + QUIET_MS
    this.wake()
  }

  activity(): void {
    if (this.quietUntil === Infinity) return
    this.quietUntil = performance.now() + QUIET_MS
    this.wake()
  }

  pointer(held: boolean): void {
    this.pointerHeld = held
    this.activity()
  }

  explore(): void {
    this.foreground = true
    this.wake()
  }

  private wake(): void {
    for (const resume of this.pending) resume()
  }

  next(signal: AbortSignal): Promise<number> {
    if (signal.aborted) return Promise.resolve(0)
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined
      let idle: number | undefined
      const cancel = () => {
        clearTimeout(timer)
        if (idle !== undefined) cancelIdleCallback(idle)
        idle = undefined
      }
      const finish = (budget: number) => {
        cancel()
        this.pending.delete(schedule)
        signal.removeEventListener('abort', abort)
        resolve(budget)
      }
      const abort = () => finish(0)
      const schedule = () => {
        cancel()
        if (this.foreground) {
          // A task boundary lets the progress UI and input run between slices.
          timer = setTimeout(() => finish(SLICE_MS), 0)
          return
        }
        if (this.pointerHeld || !Number.isFinite(this.quietUntil)) return
        const wait = this.quietUntil - performance.now()
        if (wait > 0) timer = setTimeout(schedule, wait)
        else if (typeof requestIdleCallback === 'function') {
          idle = requestIdleCallback((deadline) => {
            idle = undefined
            const budget = Math.min(SLICE_MS, deadline.timeRemaining())
            if (budget >= 2) finish(budget)
            else schedule()
          })
        } else timer = setTimeout(() => finish(SLICE_MS), 16)
      }
      this.pending.add(schedule)
      signal.addEventListener('abort', abort, { once: true })
      schedule()
    })
  }
}
