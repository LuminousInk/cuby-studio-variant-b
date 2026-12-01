import { useEffect, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import type { Engine } from '../engine/Engine'
import { authoredRef, authoredStyle, authoredZone, EXTERIOR_SLOT_LABELS, EXTERIOR_STYLES, exteriorStyle, exteriorZones, styleRef } from '../model/exterior'
import type { ExteriorDesign, ExteriorSlot } from '../model/exterior'
import type { Finishes, HomeSpec } from '../model/spec'
import { finishLabel, OPTIONS } from './state'
import { EXTERIOR_COLORS } from '../model/surfaceColor'
import type { ExteriorColorTarget, SurfaceColorEditor } from '../model/surfaceColor'
import { SurfaceColorControl } from './LuxuryColorWheel'

type Tool = 'paint' | 'pick'
type Area = ExteriorSlot | 'roof' | 'trim' | 'accent'

interface Props {
  body: RefObject<HTMLDivElement | null>
  engine: Engine | null
  home: HomeSpec
  finishes: Finishes
  design: ExteriorDesign
  colorEditor: SurfaceColorEditor
  onDesign: (design: ExteriorDesign) => void
  onFinish: (finishes: Finishes) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}

const areas: Record<Area, { label: string; target: ExteriorColorTarget }> = {
  primary: { label: EXTERIOR_SLOT_LABELS.primary, target: 'siding' },
  secondary: { label: EXTERIOR_SLOT_LABELS.secondary, target: 'stucco' },
  roof: { label: 'Roof', target: 'roof' },
  trim: { label: 'Trim / Frames', target: 'trim' },
  accent: { label: 'Accent', target: 'doors' },
}

const icons = {
  paint: 'M3 6h12v5H3z M15 8.5h3v6h-8v3 M8.5 17.5h3v4h-3z',
  pick: 'm14 7 4-4a2.1 2.1 0 0 1 3 3l-4 4 M12 5l7 7 M14 7l3 3-9 9-4 1 1-4z',
  undo: 'm9 5-6 5 6 5 M3 10h11a5 5 0 1 1 0 10h-2',
  redo: 'm15 5 6 5-6 5 M21 10H10a5 5 0 1 0 0 10h2',
}

function ToolIcon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>
}

export function ExteriorPalette({ body, engine, home, finishes, design, colorEditor, onDesign, onFinish, undo, redo, canUndo, canRedo }: Props) {
  const [area, setArea] = useState<Area>('primary')
  const [materials, setMaterials] = useState(true)
  const [target, setTarget] = useState<ExteriorColorTarget>('siding')
  const slot = area === 'secondary' ? 'secondary' : 'primary'
  const [tool, setTool] = useState<Tool | null>(null)
  const [brush, setBrush] = useState<string | null>(null)
  const [balls, setBalls] = useState<Record<string, string>>({})
  const [status, setStatus] = useState('')
  const zones = exteriorZones(home)
  const original = authoredRef(zones[slot === 'secondary' ? 1 : 0])
  const slotValue = design[slot] ?? original
  const selected = tool ? brush ?? slotValue : slotValue
  const zone = authoredZone(selected)
  const finish = exteriorStyle(zone ? authoredStyle(zone, finishes) : selected)
  const label = finish ? `${finish.style.name} · ${finish.tone.name}` : 'Original finish'

  useEffect(() => {
    if (!engine || !materials) return
    let stopped = false
    let frame = 0
    async function generate() {
      const active = engine!
      const selectedStyle = zone ? authoredStyle(zone, finishes) : selected
      const values = [...new Set([selectedStyle, ...EXTERIOR_STYLES.map((style) => styleRef(style))])].filter((value) => !balls[value])
      await active.prepareMaterialBalls(values)
      const draw = () => {
        if (stopped || values.length === 0) return
        const updates: Record<string, string> = {}
        for (const value of values.splice(0, 3)) {
          const image = active.materialBall(value)
          if (image) updates[value] = image
        }
        setBalls((previous) => ({ ...previous, ...updates }))
        if (values.length) frame = requestAnimationFrame(draw)
      }
      frame = requestAnimationFrame(draw)
    }
    void generate()
    return () => { stopped = true; cancelAnimationFrame(frame) }
    // The queue snapshots completed thumbnails, and only restarts when its active material changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, materials, selected, finishes])

  useEffect(() => {
    if (!engine || !tool) return
    const { canvas, nav } = engine
    let hovered: string | null = null
    let frame = 0
    const highlight = (key: string | null) => {
      if (key === hovered) return
      hovered = key
      engine.highlightExteriorWall(key)
      if (key) canvas.dataset.wallTarget = ''
      else delete canvas.dataset.wallTarget
    }
    const clear = () => { cancelAnimationFrame(frame); highlight(null) }
    const hover = (event: PointerEvent) => {
      cancelAnimationFrame(frame)
      if (event.pointerType !== 'mouse' || event.buttons) { highlight(null); return }
      const { clientX, clientY } = event
      frame = requestAnimationFrame(() => highlight(engine.pickExteriorWall(clientX, clientY)?.key ?? null))
    }
    nav.interceptTap = (x, y) => {
      if (nav.mode === 'plan') return false
      if (document.elementFromPoint(x, y) !== canvas) return true
      const wall = engine.pickExteriorWall(x, y)
      if (!wall) return true
      if (tool === 'pick') {
        setBrush(wall.value)
        setTool('paint')
        setStatus('Wall finish picked up.')
        return true
      }
      const walls = { ...design.walls }
      if (selected === wall.inherited) delete walls[wall.key]
      else walls[wall.key] = selected
      if (walls[wall.key] !== design.walls?.[wall.key]) {
        onDesign({ ...design, walls })
        setStatus('Wall painted.')
      }
      return true
    }
    canvas.dataset.wallTool = tool
    canvas.addEventListener('pointermove', hover)
    canvas.addEventListener('pointerleave', clear)
    canvas.addEventListener('pointerdown', clear)
    return () => {
      nav.interceptTap = undefined
      clear()
      delete canvas.dataset.wallTool
      canvas.removeEventListener('pointermove', hover)
      canvas.removeEventListener('pointerleave', clear)
      canvas.removeEventListener('pointerdown', clear)
    }
  }, [engine, tool, selected, design, onDesign])

  function choose(value: string) {
    if (tool) { setTool('paint'); setBrush(value); setStatus(''); return }
    if (design[slot] !== value) onDesign({ ...design, [slot]: value })
  }

  function toggleTool(next: Tool) {
    if (tool === next) { setTool(null); setBrush(null); setStatus(''); return }
    if (!tool) setBrush(slotValue)
    if (engine?.nav.mode === 'plan') {
      const view = home.views.find((entry) => entry.mode === 'orbit')
      if (view) engine.flyTo(view)
    }
    setStatus('')
    setTool(next)
  }

  function selectArea(next: Area) {
    setArea(next)
    setTarget(areas[next].target)
    setMaterials(next === 'primary' || next === 'secondary')
    setTool(null)
    setBrush(null)
    setStatus('')
    body.current?.scrollTo(0, 0)
  }

  const toolHint = tool === 'paint' ? 'Tap a wall to paint it.' : 'Tap a wall to pick up its finish.'
  return <>
    <div className="exterior-categories">
      <div className="exterior-slots" role="group" aria-label="Exterior finish area">
        {(Object.entries(areas) as [Area, (typeof areas)[Area]][]).map(([key, { label: name }]) => (
          <button key={key} aria-pressed={area === key} onClick={() => selectArea(key)}>{name}</button>
        ))}
      </div>
      {materials ? <button className="exterior-switch" aria-label="Surface colours" onClick={() => {
        setMaterials(false)
        setTool(null)
        setBrush(null)
        setStatus('')
        body.current?.scrollTo(0, 0)
      }}>Colour wheel</button>
      : <button className="exterior-switch" aria-label="Cladding materials" onClick={() => selectArea(slot)}>Materials</button>}
    </div>
    <div className="exterior-tools" role="group" aria-label={materials ? 'Wall tools' : 'Exterior colour tools'}>
      {materials ? <>
        <button className="exterior-icon" aria-label="Paint" title="Paint" aria-pressed={tool === 'paint'} disabled={!engine} onClick={() => toggleTool('paint')}><ToolIcon name="paint" /></button>
        <button className="exterior-icon" aria-label="Eyedropper" title="Eyedropper" aria-pressed={tool === 'pick'} disabled={!engine} onClick={() => toggleTool('pick')}><ToolIcon name="pick" /></button>
        <button className="exterior-icon" aria-label="Undo exterior change" title="Undo" disabled={!canUndo} onClick={undo}><ToolIcon name="undo" /></button>
        <button className="exterior-icon" aria-label="Redo exterior change" title="Redo" disabled={!canRedo} onClick={redo}><ToolIcon name="redo" /></button>
        <strong className="exterior-finish-name" title={tool ? toolHint : label}>{label}</strong>
        <button className="exterior-restore" disabled={!!tool || !design[slot]} onClick={() => onDesign({ ...design, [slot]: undefined })}>Restore original</button>
      </> : <>
        <select className="exterior-colour-target" aria-label="Exterior surface" value={target} onChange={(event) => {
          const next = event.currentTarget.value as ExteriorColorTarget
          const entry = (Object.keys(areas) as Area[]).find((key) => areas[key].target === next)
          setArea(entry ?? 'trim')
          setTarget(next)
          body.current?.scrollTo(0, 0)
        }}>
          {Object.entries(EXTERIOR_COLORS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <button className="exterior-icon" aria-label="Undo colour" title="Undo" disabled={!colorEditor.canUndo} onClick={colorEditor.undo}><ToolIcon name="undo" /></button>
        <button className="exterior-icon" aria-label="Redo colour" title="Redo" disabled={!colorEditor.canRedo} onClick={colorEditor.redo}><ToolIcon name="redo" /></button>
        <button className="exterior-restore" disabled={!colorEditor.colors[target]} onClick={() => colorEditor.change(target)}>Restore original</button>
      </>}
    </div>
    <span className="exterior-announcement" role="status">{status || (tool && toolHint)}</span>
    <div className="config-body exterior-body" ref={body}>
      {materials ? <div key={slot} className="exterior-materials" role="group" aria-label={tool ? 'Brush materials' : EXTERIOR_SLOT_LABELS[slot]}>
        {EXTERIOR_STYLES.map((style) => {
          const active = finish?.style.id === style.id
          const tone = active ? finish.tone : style.tones[0]
          const value = styleRef(style, tone)
          const url = balls[value] ?? balls[styleRef(style)]
          return <button key={style.id} title={style.name} aria-pressed={active} data-material={style.id} onClick={() => choose(value)}>
            <span className="exterior-ball" style={{ '--swatch': tone.swatch } as CSSProperties} aria-hidden="true">
              {url && <img src={url} alt="" draggable={false} />}
            </span>
            <span>{style.name}</span>
          </button>
        })}
      </div> : <>
        <SurfaceColorControl key={target} editor={colorEditor} target={target} exterior wood={target === 'siding' || target === 'doors'} showHistory={false} original={{
          hex: engine?.surfaceColorDefault(target) ?? '#b3a28a', finish: target === 'stucco' ? 'stucco' : target === 'siding' ? 'stain' : 'matte',
        }} />
        {target === 'trim' && <label className="config-paint-target">Window frame material
          <select value={finishes.frames} onChange={(event) => onFinish({ ...finishes, frames: event.currentTarget.value as Finishes['frames'] })}>
            {OPTIONS.frames.map((value) => <option key={value} value={value}>{finishLabel('frames', value)}</option>)}
          </select>
        </label>}
      </>}
    </div>
  </>
}
