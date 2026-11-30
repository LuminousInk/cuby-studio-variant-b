import { Vector3 } from 'three'
import type { TourPlan, TourPose } from './tourPath'

export interface TourStatus {
  title: string
  caption: string
  index: number
  count: number
  paused: boolean
}

const DIP = 0.23

export class TourPlayer {
  private readonly pose: TourPose = { position: new Vector3(), yaw: 0, pitch: 0, fov: 50, mode: 'orbit' }
  private index = 0
  private elapsed = 0
  private elapsedTotal = 0
  private announced = -1
  private skipTarget = -1
  private skipElapsed = 0
  private paused = false
  private readonly total: number

  constructor(readonly plan: TourPlan, private readonly events: {
    pose: (pose: TourPose, fade: number) => void
    status: (status: TourStatus) => void
    hourProgress: (progress: number) => void
    finish: () => void
  }) {
    this.total = plan.shots.reduce((sum, shot) => sum + shot.duration + shot.hold + (shot.cut ? DIP : 0), 0)
  }

  get playing(): boolean { return !this.paused }

  get moving(): boolean {
    const shot = this.plan.shots[this.index]
    return !this.paused && (this.skipTarget >= 0 || this.elapsed < shot.duration + (shot.cut ? DIP : 0))
  }

  togglePause(): void {
    this.paused = !this.paused
    this.announce()
  }

  skip(): void {
    if (this.skipTarget < 0) this.skipElapsed = 0
    this.skipTarget = Math.min(this.plan.shots.length, Math.max(0, this.announced, this.skipTarget) + 1)
    if (this.paused) this.landSkip()
  }

  private landSkip(): void {
    const next = this.skipTarget
    this.skipTarget = -1
    if (next >= this.plan.shots.length) { this.events.finish(); return }
    this.index = next
    const shot = this.plan.shots[next]
    this.elapsed = (shot.cut ? DIP : 0) + shot.duration
    this.elapsedTotal = this.plan.shots.slice(0, next).reduce((sum, s) => sum + s.duration + s.hold + (s.cut ? DIP : 0), 0) + this.elapsed
    this.update(0)
  }

  private announce(): void {
    const { title, caption } = this.plan.shots[this.announced < 0 ? this.index : this.announced]
    this.events.status({ title, caption, index: Math.max(0, this.announced), count: this.plan.shots.length, paused: this.paused })
  }

  update(dt: number): void {
    if (this.paused && dt > 0) return
    if (this.skipTarget >= 0) {
      this.skipElapsed += dt
      if (this.skipElapsed >= DIP) { this.landSkip(); return }
      this.events.pose(this.pose, 1 - this.skipElapsed / DIP)
      return
    }
    this.elapsed += dt
    this.elapsedTotal += dt
    let current = this.plan.shots[this.index]
    const length = current.duration + current.hold + (current.cut ? DIP : 0)
    if (this.elapsed >= length) {
      if (this.index === this.plan.shots.length - 1) { this.events.finish(); return }
      this.elapsed -= length
      current = this.plan.shots[++this.index]
    }
    const cutTime = current.cut ? DIP : 0
    // At a closed exterior threshold, dip to black before changing sides.
    if (this.elapsed < cutTime) {
      this.events.pose(this.pose, 1 - this.elapsed / DIP)
      return
    }
    if (this.announced !== this.index) { this.announced = this.index; this.announce() }
    const local = this.elapsed - cutTime
    current.sample(current.duration ? Math.min(1, local / current.duration) : 1, this.pose)
    this.events.pose(this.pose, current.cut ? Math.min(1, local / DIP) : 1)
    this.events.hourProgress(Math.min(1, this.elapsedTotal / (this.total - 2.65)))
  }
}
