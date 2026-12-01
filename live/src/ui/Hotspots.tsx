import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Vector3 } from 'three'
import type { Engine } from '../engine/Engine'
import { hotspotImage, hotspotLink, hotspotOpacity } from '../model/hotspots'
import type { HotspotSpec, ViewSpec } from '../model/spec'
import { IconClose, IconInfo } from './icons'

interface Props {
  engine: Engine
  hotspots: HotspotSpec[]
  selected?: string
  onSelect: (id: string) => void
  onMove?: (id: string, x: number, y: number) => void
}

export function HotspotMarkers({ engine, hotspots, selected, onSelect, onMove }: Props) {
  const editable = !!onMove
  const overlay = useRef<HTMLDivElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const refresh = useRef<() => void>(null)
  const suppressClick = useRef(false)
  const drag = useRef<{ id: string; sx: number; sy: number; x: number; y: number; moved: boolean } | null>(null)

  useEffect(() => {
    if (!hotspots.length) return
    const point = new Vector3(), projected = new Vector3()
    const cull = new Map<string, number>()
    let lastCull = -Infinity
    const tick = () => {
      const now = performance.now()
      const root = overlay.current
      const camera = engine.activeCamera
      if (!root || engine.renderPaused) return
      const stage = engine.canvas.getBoundingClientRect()
      if (!stage.width || !stage.height) return
      const origin = root.getBoundingClientRect()
      camera.updateMatrixWorld()
      const check = now - lastCull >= 100
      if (check) lastCull = now
      for (const item of hotspots) {
        const button = buttons.current.get(item.id)
        if (!button) continue
        const moving = drag.current?.id === item.id && drag.current.moved ? drag.current : null
        point.fromArray(item.position)
        projected.copy(point).project(camera)
        const distance = point.distanceTo(camera.position)
        const x = moving ? moving.x : stage.left + (projected.x + 1) * stage.width / 2
        const y = moving ? moving.y : stage.top + (1 - projected.y) * stage.height / 2
        const inFrame = x >= stage.left + 22 && x <= stage.right - 22 && y >= stage.top + 22 && y <= stage.bottom - 22
        const inLevel = (engine.projectionMode ? engine.projectionMode !== 'top' : engine.nav.mode !== 'plan') || !engine.activePlanLevel || engine.activePlanLevel === item.level
        const inView = inFrame && inLevel && Math.abs(projected.z) <= 1
        let opacity = moving ? 1 : inView ? (editable ? 1 : hotspotOpacity(distance, projected.z)) : 0
        if (opacity && !moving && !editable) {
          if (check || !cull.has(item.id)) {
            const hit = engine.pickHotspotOccluder(x, y, distance)
            const obstruction = hit ? distance - hit.point.distanceTo(point) : undefined
            cull.set(item.id, hotspotOpacity(distance, projected.z,
              hit && projected.z > hit.point.project(camera).z ? obstruction : undefined))
          }
          opacity = Math.min(opacity, cull.get(item.id) ?? 0)
        } else cull.delete(item.id)
        button.hidden = !opacity
        if (opacity) {
          button.style.opacity = String(opacity)
          button.style.transform = `translate3d(${x - origin.left - 22}px,${y - origin.top - 22}px,0)`
        }
      }
    }
    refresh.current = tick
    const stop = engine.observeSceneOverlay(tick)
    return () => { refresh.current = null; stop() }
  }, [engine, hotspots, editable])

  const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current
    drag.current = null
    if (current?.moved && event.type === 'pointerup') {
      suppressClick.current = true
      onMove?.(current.id, event.clientX, event.clientY)
    }
    refresh.current?.()
  }

  if (!hotspots.length) return null
  return <div ref={overlay} className="hotspot-layer">
    {hotspots.map((spot) => <button key={spot.id} ref={(button) => {
      if (button) buttons.current.set(spot.id, button)
      else buttons.current.delete(spot.id)
    }} className="hotspot-marker glass" type="button" hidden aria-label={spot.title || 'Untitled hotspot'}
      aria-pressed={selected === spot.id} data-movable={onMove ? '' : undefined}
      onPointerDown={onMove && ((e) => {
        if (!e.isPrimary || e.button !== 0) return
        suppressClick.current = false
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { id: spot.id, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, moved: false }
      })}
      onPointerMove={onMove && ((e) => {
        const current = drag.current
        if (!current || current.id !== spot.id || !e.currentTarget.hasPointerCapture(e.pointerId)) return
        current.moved ||= Math.hypot(e.clientX - current.sx, e.clientY - current.sy) > 6
        current.x = e.clientX
        current.y = e.clientY
        if (current.moved) refresh.current?.()
      })}
      onPointerUp={onMove && finishDrag} onPointerCancel={onMove && finishDrag}
      onClick={(e) => {
        if (!suppressClick.current || !e.detail) onSelect(spot.id)
        suppressClick.current = false
      }}>
      <IconInfo size={19} />
    </button>)}
  </div>
}

export function ViewerHotspots({ engine, hotspots, views, onView }: {
  engine: Engine
  hotspots: HotspotSpec[]
  views: ViewSpec[]
  onView: (view: ViewSpec) => void
}) {
  const [selected, setSelected] = useState<string>()
  const spot = hotspots.find(({ id }) => id === selected)
  const image = hotspotImage(spot?.image)
  const link = spot?.kind === 'link' ? hotspotLink(spot.link || spot.body.trim()) : undefined
  const view = spot?.kind === 'view' ? views.find(({ id }) => id === spot.view) : undefined
  return <>
    <HotspotMarkers engine={engine} hotspots={hotspots} selected={selected} onSelect={(id) => setSelected(id === selected ? undefined : id)} />
    {spot && <section className="hotspot-card glass" aria-label="Hotspot details" onKeyDown={(e) => {
      if (e.key === 'Escape') { e.stopPropagation(); setSelected(undefined) }
    }}>
      <header><h2>{spot.title || 'Untitled hotspot'}</h2><button type="button" className="act" aria-label="Close hotspot" onClick={() => setSelected(undefined)}><IconClose size={18} /></button></header>
      {image && <img src={image} alt="" />}
      {spot.body && <p>{spot.body}</p>}
      {link && <a className="hotspot-action" href={link} target="_blank" rel="noopener noreferrer">Open link ↗</a>}
      {view && <button type="button" className="hotspot-action" onClick={() => { onView(view); setSelected(undefined) }}>Go to view</button>}
    </section>}
  </>
}
