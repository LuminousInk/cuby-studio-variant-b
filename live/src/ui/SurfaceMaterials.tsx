import { useEffect, useRef, useState } from 'react'
import type { Engine } from '../engine/Engine'
import { ITEM_FINISHES } from '../furniture/catalog'
import { EXTERIOR_STYLES, styleRef } from '../model/exterior'
import { FLOOR_FINISHES, SURFACE_CATEGORIES } from '../model/surfaceFinish'
import type { SurfaceCategory, SurfaceTarget } from '../model/surfaceFinish'
import { wallFinish, WALL_FINISHES } from '../model/wallFinish'
import { faceColorKey } from '../model/surfaceColor'
import type { SurfaceColorEditor } from '../model/surfaceColor'
import { SurfaceColorControl } from './LuxuryColorWheel'
import { IconClose } from './icons'
import { PanelSurface } from './motion'

const labels: Record<SurfaceCategory, string> = { wall: 'Walls', cladding: 'Cladding', floor: 'Floors', cabinet: 'Cabinets' }
const entries = (options: Record<string, { label: string; color: string }>) =>
  Object.entries(options).map(([id, { label, color }]) => ({ id, label, color }))
const library = {
  wall: WALL_FINISHES.flatMap(({ label, swatch, surface }, index) =>
    surface === 'limewash' || surface === 'venetian' ? [] : [{ id: String(index), label, color: swatch }]),
  cladding: EXTERIOR_STYLES.flatMap((style) => style.tones.map((tone) =>
    ({ id: styleRef(style, tone), label: style.name + ' · ' + tone.name, color: tone.swatch }))),
  floor: entries(FLOOR_FINISHES),
  cabinet: entries(ITEM_FINISHES.wood),
}

interface Props {
  engine: Engine
  colorEditor: SurfaceColorEditor
  onClose: () => void
  onApply: (target: SurfaceTarget, finish?: string) => void
  onUndo: (category: SurfaceCategory) => void
  canUndo: (category: SurfaceCategory) => boolean
  current: (target: SurfaceTarget) => string | undefined
  onToast: (message: string) => void
}

export function SurfaceMaterials(props: Props) {
  const { engine, colorEditor, onClose, onApply, onUndo, canUndo, current } = props
  const latest = useRef(props)
  latest.current = props
  const [category, setCategory] = useState<SurfaceCategory>('cladding')
  const [armed, setArmed] = useState<{ category: SurfaceCategory; id: string }>()
  const [focus, setFocus] = useState<{ target: SurfaceTarget; x: number; y: number }>()
  const dragging = useRef<typeof armed>(undefined)
  const resume = useRef(armed)
  resume.current = armed
  const wallColorKey = focus?.target.category === 'wall' ? faceColorKey(focus.target.face.id) : undefined
  const wallColorBase = focus?.target.category === 'wall' ? wallFinish(Number(current(focus.target))) : undefined
  const loaded = engine.spec?.id

  useEffect(() => {
    const { nav, canvas } = engine
    const previous = nav.interceptTap
    const pick = (x: number, y: number, material?: NonNullable<typeof armed>) => {
      if (nav.mode === 'plan' && engine.activeCamera === engine.camera) return false
      const target = engine.pickSurface(x, y)
      if (!target) {
        if (material) latest.current.onToast('Choose a compatible surface.')
        else setFocus(undefined)
        return false
      }
      if (material) {
        if (target.category !== material.category) {
          latest.current.onToast(`Choose a surface in ${labels[material.category].toLowerCase()}.`)
          return true
        }
        latest.current.onApply(target, material.id)
        setArmed(undefined)
      }
      setFocus({ target, x, y })
      return true
    }
    const intercept = (x: number, y: number) => pick(x, y, resume.current)
    nav.interceptTap = intercept
    const dragover = (event: DragEvent) => { if (dragging.current) event.preventDefault() }
    const drop = (event: DragEvent) => {
      if (!dragging.current) return
      event.preventDefault()
      pick(event.clientX, event.clientY, dragging.current)
      dragging.current = undefined
    }
    canvas.addEventListener('dragover', dragover)
    canvas.addEventListener('drop', drop)
    return () => {
      if (nav.interceptTap === intercept) nav.interceptTap = previous
      canvas.removeEventListener('dragover', dragover)
      canvas.removeEventListener('drop', drop)
    }
  }, [engine, loaded])

  return <>
    <PanelSurface id="materials-panel" className="surface-library glass" label="Materials" side="right">
      <header className="explore-panel-heading"><h2>Materials</h2><button type="button" aria-label="Close materials" data-panel-focus onClick={onClose}><IconClose size={18} /></button></header>
      <div className="explore-segments" role="group" aria-label="Material categories">{SURFACE_CATEGORIES.map((value) =>
        <button type="button" key={value} aria-pressed={category === value} onClick={() => { setCategory(value); setArmed(undefined) }}>{labels[value]}</button>)}</div>
      <p role="status">{armed ? 'Tap a matching surface to apply the finish.' : 'Tap a surface to open its picker, or choose a finish to apply.'}</p>
      <MaterialChoices key={category} category={category} engine={engine} selected={armed?.category === category ? armed.id : undefined}
        onChoose={(id) => setArmed(armed?.id === id && armed.category === category ? undefined : { category, id })}
        onDrag={(id) => { dragging.current = id ? { category, id } : undefined }} />
    </PanelSurface>
    {focus && <section className={`surface-picker glass${wallColorKey ? ' surface-colour-picker' : ''}`} aria-label="Surface material picker"
      style={{ '--tap-x': focus.x + 'px', '--tap-y': focus.y + 'px' } as React.CSSProperties}>
      <header className="explore-panel-heading"><h2>{focus.target.label}</h2>
        <button type="button" aria-label="Close surface picker" onClick={() => setFocus(undefined)}><IconClose size={18} /></button></header>
      {wallColorKey && <SurfaceColorControl editor={colorEditor} target={wallColorKey}
        original={{ hex: wallColorBase?.color ?? engine.surfaceColorDefault(wallColorKey),
          finish: wallColorBase?.surface === 'limewash' || wallColorBase?.surface === 'venetian' ? wallColorBase.surface : 'matte' }} />}
      <MaterialChoices key={focus.target.category} category={focus.target.category} selected={current(focus.target)} engine={engine}
        onChoose={(id) => onApply(focus.target, id)} />
      <div className="explore-segments">
        <button type="button" onClick={() => onApply(focus.target)}>Reset</button>
        <button type="button" disabled={!canUndo(focus.target.category)} onClick={() => onUndo(focus.target.category)}>Undo</button>
      </div>
    </section>}
  </>
}

function MaterialChoices({ category, engine, selected, onChoose, onDrag }: {
  category: SurfaceCategory; engine: Engine; selected?: string; onChoose: (id: string) => void; onDrag?: (id?: string) => void
}) {
  const [count, setCount] = useState(8)
  const [balls, setBalls] = useState<Record<string, string>>({})
  const options = library[category]
  useEffect(() => {
    let active = true, frame = 0
    const visible = options.slice(0, count).map(({ id }) => id)
    void engine.prepareSurfaceBalls(category, visible).then(() => {
      const render = () => {
        const id = visible.shift()
        if (!active || !id) return
        const image = engine.surfaceBall(category, id)
        if (image) setBalls((current) => current[id] === image ? current : { ...current, [id]: image })
        if (visible.length) frame = requestAnimationFrame(render)
      }
      if (active) frame = requestAnimationFrame(render)
    }).catch(() => { /* Keep the finish swatches when a GPU preview cannot be prepared. */ })
    return () => { active = false; cancelAnimationFrame(frame) }
  }, [category, count, engine, options])
  return <>
    <div className="material-choices">
      {options.slice(0, count).map(({ id, label, color }) => <button type="button" key={id} aria-pressed={selected === id} onClick={() => onChoose(id)}
        draggable={!!onDrag} onDragStart={onDrag && ((event) => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData('text/plain', label)
          onDrag(id)
        })} onDragEnd={onDrag && (() => onDrag())}>
        {balls[id] ? <img src={balls[id]} alt="" draggable={false} /> : <span className="material-swatch" style={{ background: color }} />}
        <span>{label}</span>
      </button>)}
    </div>
    {count < options.length && <button type="button" className="material-more" onClick={() => setCount((visible) => visible + 8)}>More finishes</button>}
  </>
}
