import { useEffect, useRef, useState } from 'react'

/** Thumb stick for walking on touch screens. Reports x (strafe) and y (forward) in -1..1. */
export function Joystick({ onChange }: { onChange: (x: number, y: number) => void }) {
  const base = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0, on: false })
  const id = useRef<number | null>(null)
  const R = 46

  useEffect(() => () => onChange(0, 0), [onChange])

  const move = (cx: number, cy: number) => {
    const r = base.current!.getBoundingClientRect()
    let dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2)
    const d = Math.hypot(dx, dy)
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R }
    setKnob({ x: dx, y: dy, on: true })
    // gentle response curve: precise near the centre, fast at the rim
    const k = (v: number) => Math.sign(v) * Math.pow(Math.abs(v) / R, 1.4)
    onChange(k(dx), -k(dy))
  }
  return (
    <div
      ref={base}
      className={`joystick ${knob.on ? 'on' : ''}`}
      onPointerDown={(e) => { e.stopPropagation(); id.current = e.pointerId; (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e.clientX, e.clientY) }}
      onPointerMove={(e) => { if (id.current === e.pointerId) move(e.clientX, e.clientY) }}
      onPointerUp={(e) => { if (id.current === e.pointerId) { id.current = null; setKnob({ x: 0, y: 0, on: false }); onChange(0, 0) } }}
      onPointerCancel={() => { id.current = null; setKnob({ x: 0, y: 0, on: false }); onChange(0, 0) }}
      aria-label="Move"
    >
      <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  )
}
