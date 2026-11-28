import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Engine } from '../engine/Engine'
import { authoredRef, authoredStyle, authoredZone, EXTERIOR_SLOT_LABELS, EXTERIOR_STYLES, exteriorStyle, exteriorZones, styleRef } from '../model/exterior'
import type { ExteriorDesign, ExteriorSlot } from '../model/exterior'
import type { Finishes, HomeSpec } from '../model/spec'
import { finishLabel, finishSwatch, OPTIONS } from './state'

type Tool = 'paint' | 'pick'
type Slot = ExteriorSlot | 'roof' | 'trim' | 'accent'

interface Props {
  engine: Engine | null
  home: HomeSpec
  finishes: Finishes
  design: ExteriorDesign
  onDesign: (design: ExteriorDesign) => void
  onFinish: (finishes: Finishes) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}

const slots = [
  ['primary', EXTERIOR_SLOT_LABELS.primary], ['secondary', EXTERIOR_SLOT_LABELS.secondary],
  ['roof', 'Roof'], ['trim', 'Trim/Frames'], ['accent', 'Accent'],
] as const satisfies ReadonlyArray<readonly [Slot, string]>

const icons = {
  paint: 'M3 6h12v5H3z M15 8.5h3v6h-8v3 M8.5 17.5h3v4h-3z',
  pick: 'm14 7 4-4a2.1 2.1 0 0 1 3 3l-4 4 M12 5l7 7 M14 7l3 3-9 9-4 1 1-4z',
  undo: 'm9 5-6 5 6 5 M3 10h11a5 5 0 1 1 0 10h-2',
  redo: 'm15 5 6 5-6 5 M21 10H10a5 5 0 1 0 0 10h2',
}

function ToolIcon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>
}

export function ExteriorPalette({ engine, home, finishes, design, onDesign, onFinish, undo, redo, canUndo, canRedo }: Props) {
  const [slot, setSlot] = useState<Slot>('primary')
  const [tool, setTool] = useState<Tool | null>(null)
  const [brush, setBrush] = useState<string | null>(null)
  const [balls, setBalls] = useState<Record<string, string>>({})
  const [status, setStatus] = useState('')
  const styleSlot = slot === 'primary' || slot === 'secondary'
  const zones = exteriorZones(home)
  const original = authoredRef(zones[slot === 'secondary' ? 1 : 0])
  const slotValue = styleSlot ? design[slot] ?? original : original
  const selected = tool ? brush ?? slotValue : slotValue
  const zone = authoredZone(selected)
  const finish = exteriorStyle(zone ? authoredStyle(zone, finishes) : selected)
  const label = finish ? `${finish.style.name} · ${finish.tone.name}` : 'Original finish'

  useEffect(() => {
    if (!engine || !styleSlot) return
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
  }, [engine, selected, styleSlot, finishes])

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
    if (!styleSlot) return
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

  return <>
    <div className="exterior-slots" role="group" aria-label="Exterior finish area">
      {slots.map(([key, name]) => (
        <button key={key} aria-pressed={slot === key} onClick={() => { setSlot(key); setTool(null); setBrush(null); setStatus('') }}>{name}</button>
      ))}
    </div>
    {styleSlot ? <>
      <div className="exterior-tools" role="group" aria-label="Wall tools">
        <button aria-pressed={tool === 'paint'} disabled={!engine} onClick={() => toggleTool('paint')}><ToolIcon name="paint" />Paint</button>
        <button aria-pressed={tool === 'pick'} disabled={!engine} onClick={() => toggleTool('pick')}><ToolIcon name="pick" />Eyedropper</button>
        <span className="exterior-history">
          <button aria-label="Undo exterior change" title="Undo" disabled={!canUndo} onClick={undo}><ToolIcon name="undo" /></button>
          <button aria-label="Redo exterior change" title="Redo" disabled={!canRedo} onClick={redo}><ToolIcon name="redo" /></button>
        </span>
      </div>
      {tool && <p className="exterior-tool-hint">{tool === 'paint' ? 'Tap a wall to paint it. Drag to orbit.' : 'Tap a wall to pick up its finish.'}</p>}
      <span className="exterior-announcement" role="status">{status}</span>
      <div className="exterior-selection">
        <div className="exterior-active">
          <strong>{label}</strong>
          {!tool && design[slot] && <button onClick={() => onDesign({ ...design, [slot]: undefined })}>Restore original</button>}
          {!tool && !design[slot] && <span>Original</span>}
        </div>
        <div className="exterior-tones" role="group" aria-label={finish ? `${finish.style.name} colors` : 'Finish colors'}>
          {finish?.style.tones.map((tone) => (
            <button key={tone.id} title={tone.name} aria-label={tone.name} aria-pressed={tone.id === finish.tone.id} onClick={() => choose(styleRef(finish.style, tone))}>
              <i style={{ background: tone.swatch }} />
            </button>
          ))}
        </div>
      </div>
      <div key={slot} className="exterior-materials" role="group" aria-label={tool ? 'Brush materials' : EXTERIOR_SLOT_LABELS[slot]}>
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
      </div>
    </> : <>
      {slot === 'roof' && <FinishRow title="Roof" field="roof" finishes={finishes} onFinish={onFinish} />}
      {slot === 'trim' && <>
        <FinishRow title="Trim & posts" field="trim" finishes={finishes} onFinish={onFinish} />
        <FinishRow title="Window frames" field="frames" finishes={finishes} onFinish={onFinish} />
      </>}
      {slot === 'accent' && <FinishRow title="Entry door" field="door" finishes={finishes} onFinish={onFinish} />}
    </>}
  </>
}

function FinishRow({ title, field, finishes, onFinish }: {
  title: string; field: 'roof' | 'trim' | 'frames' | 'door'; finishes: Finishes; onFinish: (value: Finishes) => void
}) {
  return <section className="group">
    <h3 className="group-title">{title} <em>{finishLabel(field, finishes[field])}</em></h3>
    <div className="exterior-tones" role="group" aria-label={title}>
      {OPTIONS[field].map((value) => (
        <button key={value} title={finishLabel(field, value)} aria-label={finishLabel(field, value)} aria-pressed={finishes[field] === value}
          onClick={() => onFinish({ ...finishes, [field]: value })}>
          <i style={{ background: finishSwatch(field, value) }} />
        </button>
      ))}
    </div>
  </section>
}
