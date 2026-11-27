import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

const radius = 31
const deadZone = 7

interface Stick {
  x: number
  y: number
  dx: number
  dy: number
}

/** A lower-left touch arms the stick. A quick tap there still goes to the walk navigator. */
export function Joystick({ canvas, onChange }: {
  canvas: RefObject<HTMLCanvasElement | null>
  onChange: (x: number, y: number) => void
}) {
  const [stick, setStick] = useState<Stick | null>(null)

  useEffect(() => {
    const stage = canvas.current
    if (!stage) return
    let active: { id: number; x: number; y: number } | null = null

    const release = () => {
      active = null
      setStick(null)
      onChange(0, 0)
    }
    const down = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      if (!event.isPrimary) {
        if (active) release()
        return
      }
      const rect = stage.getBoundingClientRect()
      const { clientX: x, clientY: y } = event
      if (x > rect.left + rect.width * 0.42 || y < rect.top + rect.height * 0.6) return
      active = { id: event.pointerId, x, y }
      setStick({ x, y, dx: 0, dy: 0 })
    }
    const move = (event: PointerEvent) => {
      if (active?.id !== event.pointerId) return
      event.preventDefault()
      const dx = event.clientX - active.x
      const dy = event.clientY - active.y
      const distance = Math.hypot(dx, dy)
      const travel = Math.min(radius, Math.max(0, distance - deadZone))
      const scale = distance > 0 ? travel / distance : 0
      const strength = Math.pow(travel / radius, 1.4)
      setStick({ x: active.x, y: active.y, dx: dx * scale, dy: dy * scale })
      onChange(distance ? dx / distance * strength : 0, distance ? -dy / distance * strength : 0)
    }
    const up = (event: PointerEvent) => {
      if (active?.id === event.pointerId) release()
    }

    stage.addEventListener('pointerdown', down, true)
    stage.addEventListener('pointermove', move, true)
    stage.addEventListener('pointerup', up, true)
    stage.addEventListener('pointercancel', up, true)
    stage.addEventListener('lostpointercapture', up, true)
    return () => {
      stage.removeEventListener('pointerdown', down, true)
      stage.removeEventListener('pointermove', move, true)
      stage.removeEventListener('pointerup', up, true)
      stage.removeEventListener('pointercancel', up, true)
      stage.removeEventListener('lostpointercapture', up, true)
      onChange(0, 0)
    }
  }, [canvas, onChange])

  if (!stick) return null
  return (
    <div className="joystick" style={{ left: stick.x, top: stick.y }} aria-hidden>
      <i style={{ transform: `translate(${stick.dx}px, ${stick.dy}px)` }} />
    </div>
  )
}
