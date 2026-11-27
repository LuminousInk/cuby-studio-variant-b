import * as THREE from 'three'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Engine } from '../engine/Engine'
import { WALL_HUNG, worldPoint } from '../furniture/snap'
import type { FurnitureItem } from '../model/spec'
import { stageRay } from './furnitureEditing'
import type { FurniturePreview } from './furnitureEditing'
import type { PlanItem } from './planDrawing'

interface Props {
  engine: Engine
  selected?: PlanItem
  ghost: FurniturePreview | null
  base: (it: FurnitureItem) => number
  onTap: (x: number, y: number) => void
  onAim: (x: number, y: number) => void
  onLeave: () => void
  onRotate: (rotation: number) => void
  onFit: () => void
  onExpand: () => void
  armed: boolean
  expanded: boolean
}

export function ModelFurnitureControls(props: Props) {
  const { engine, ghost, selected, base } = props
  const latest = useRef(props)
  latest.current = props
  const handle = useRef<HTMLButtonElement>(null)
  const [rotation, setRotation] = useState<number | null>(null)
  const gesture = useRef<{ id: number; angle: number; rot: number; next: number | null } | null>(null)
  const outline = useRef<THREE.LineSegments | null>(null)
  const current = rotation !== null && selected ? { ...selected, item: { ...selected.item, rot: rotation } } : selected
  const shown = ghost ?? current
  const anchor = shown ? base(shown.item) : 0

  useEffect(() => {
    const canvas = engine.canvas
    let press: { id: number; x: number; y: number } | null = null
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || press) { press = null; return }
      press = { id: event.pointerId, x: event.clientX, y: event.clientY }
    }
    const move = (event: PointerEvent) => {
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 7) press = null
      if (!event.buttons && latest.current.armed) latest.current.onAim(event.clientX, event.clientY)
    }
    const up = (event: PointerEvent) => {
      if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 7) {
        latest.current.onTap(event.clientX, event.clientY)
      }
      press = null
    }
    const leave = () => { if (latest.current.armed) latest.current.onLeave() }
    const cancel = () => { press = null; leave() }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointerleave', leave)
    canvas.addEventListener('pointercancel', cancel)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('pointercancel', cancel)
    }
  }, [engine])

  useEffect(() => {
    const box = new THREE.BoxGeometry(1, 1, 1)
    const edges = new THREE.EdgesGeometry(box)
    box.dispose()
    const material = new THREE.LineBasicMaterial({ color: '#ffe0a3', transparent: true, opacity: 0.92, depthTest: false, depthWrite: false, toneMapped: false })
    const line = new THREE.LineSegments(edges, material)
    line.renderOrder = 100
    line.visible = false
    engine.scene.add(line)
    outline.current = line
    return () => {
      engine.scene.remove(line)
      edges.dispose()
      material.dispose()
      outline.current = null
    }
  }, [engine])

  useEffect(() => {
    const line = outline.current
    if (!line) return
    line.visible = !!shown
    if (!shown) return
    const { item, box } = shown
    const center = worldPoint(item, (box.min[0] + box.max[0]) / 2, (box.min[2] + box.max[2]) / 2)
    line.rotation.y = (item.rot ?? 0) * Math.PI / 180
    line.position.set(center[0], anchor + (box.min[1] + box.max[1]) / 2 + 0.01, center[1])
    line.scale.set(box.max[0] - box.min[0], Math.max(0.025, box.max[1] - box.min[1]), box.max[2] - box.min[2])
    ;(line.material as THREE.LineBasicMaterial).color.set(ghost?.warning ? '#ff9a79' : '#ffdfa3')
  }, [shown, anchor, ghost])

  useEffect(() => {
    if (!current || ghost || !handle.current) return
    const button = handle.current
    const { item, box } = current
    const where = worldPoint(item, (box.min[0] + box.max[0]) / 2, box.min[2] - 0.42)
    const p = new THREE.Vector3()
    let frame = 0
    const update = () => {
      const r = engine.canvas.getBoundingClientRect()
      p.set(where[0], anchor + Math.max(0.03, box.min[1]), where[1]).project(engine.camera)
      const visible = Math.abs(p.x) < 0.91 && Math.abs(p.y) < 0.91 && Math.abs(p.z) < 1
      button.hidden = !visible && !gesture.current
      if (visible) {
        const x = Math.round(r.left + (p.x + 1) * r.width / 2), y = Math.round(r.top + (1 - p.y) * r.height / 2)
        const transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
        if (button.style.transform !== transform) button.style.transform = transform
      }
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [engine, current, ghost, anchor])

  function pointerAngle(x: number, y: number) {
    if (!selected) return null
    const baseY = base(selected.item) + Math.max(0.03, selected.box.min[1])
    const hit = stageRay(engine, x, y).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -baseY), new THREE.Vector3())
    return hit ? Math.atan2(hit.x - selected.item.x, hit.z - selected.item.z) * 180 / Math.PI : null
  }

  return createPortal(<>
    <div className="model-editor-controls" data-armed={props.armed ? '' : undefined}>
      <button className="model-fit glass" type="button" onClick={props.onFit}>Fit view</button>
      <button className="model-fit model-expand glass" type="button" aria-expanded={props.expanded} onClick={props.onExpand}>
        {props.expanded ? 'Show editing controls' : 'Expand canvas'}
      </button>
      {ghost && <span className={`model-placement glass ${ghost.warning ? 'warning' : ''}`} role="status">{ghost.hint}</span>}
    </div>
    {current && !ghost && !WALL_HUNG.has(current.item.type) && <button ref={handle} className="model-rotate plan-rotate" type="button"
      aria-label="Rotate furniture in 3D" title="Drag to rotate"
      onPointerDown={(e) => {
        if (e.button !== 0 || gesture.current) return
        const angle = pointerAngle(e.clientX, e.clientY)
        if (angle === null) return
        const rot = selected?.item.rot ?? 0
        gesture.current = { id: e.pointerId, angle, rot, next: null }
        if (e.nativeEvent.isTrusted) e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const start = gesture.current
        if (!start || start.id !== e.pointerId) return
        const angle = pointerAngle(e.clientX, e.clientY)
        if (angle === null) return
        start.next = ((Math.round((start.rot + angle - start.angle) / 5) * 5) % 360 + 360) % 360
        setRotation(start.next)
      }}
      onPointerUp={(e) => {
        if (gesture.current?.id !== e.pointerId) return
        const value = gesture.current.next ?? ((gesture.current.rot + 15) % 360)
        gesture.current = null
        setRotation(null)
        props.onRotate(value)
      }}
      onLostPointerCapture={() => { gesture.current = null; setRotation(null) }}
      onClick={(e) => { if (e.detail === 0) props.onRotate(((current.item.rot ?? 0) + 15) % 360) }}>↻</button>}
  </>, engine.canvas.parentElement!)
}
