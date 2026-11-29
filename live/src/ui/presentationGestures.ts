import { useRef } from 'react'
import type { PointerEvent } from 'react'

type Point = { x: number; y: number }

export function usePresentationPointers(onMove: (from: Point, to: Point, pinch: number) => void) {
  const pointers = useRef(new Map<number, Point>())
  const measure = () => {
    const [a, b] = pointers.current.values()
    if (!b) return { center: a, distance: 0 }
    return { center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, distance: Math.hypot(a.x - b.x, a.y - b.y) }
  }
  const point = (event: PointerEvent<HTMLElement>) => ({ x: event.clientX, y: event.clientY })
  const end = (event: PointerEvent<HTMLElement>) => { pointers.current.delete(event.pointerId) }
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0 || pointers.current.size >= 2) return
      event.currentTarget.setPointerCapture(event.pointerId)
      pointers.current.set(event.pointerId, point(event))
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (!pointers.current.has(event.pointerId)) return
      const before = measure()
      pointers.current.set(event.pointerId, point(event))
      const after = measure()
      onMove(before.center, after.center, before.distance > 0 ? after.distance / before.distance : 1)
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  }
}
