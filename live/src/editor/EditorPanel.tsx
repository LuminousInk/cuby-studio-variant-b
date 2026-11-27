import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useIsPresent } from 'motion/react'
import type { Engine } from '../engine/Engine'
import { assetUrl, INTERIOR_PALETTES } from '../engine/materials'
import type { CladdingZone, FloorZone, FurnitureItem, HomeSpec, OpeningSpec, RoomKind, V2 } from '../model/spec'
import { ITEM_FINISHES, itemFinishKinds } from '../furniture/catalog'
import type { CatalogEntry } from '../furniture/catalog'
import { SURFACE_ITEMS } from '../model/lint'
import { roomOfPoint } from '../layout/room'
import { WALL_HUNG } from '../furniture/snap'
import { IconClose, IconEdit } from '../ui/icons'
import { PlanCanvas, type Selection, type Tool } from './PlanCanvas'
import { furnitureBounds } from './furnitureBounds'
import { FurnitureCatalog } from './FurnitureCatalog'
import { ModelFurnitureControls } from './ModelFurnitureControls'
import { catalogName, floorHit, focusModel, furnishRoom, pickFurniture, placementContext, stageRay } from './furnitureEditing'
import type { FurniturePreview, FurnitureTarget, PlanTarget } from './furnitureEditing'
import { feetInches } from './planGeometry'
import {
  History, addFurniture, clone, deleteFurniture, deleteOpening, deleteWall, level, splitWall, updateFurniture, updateOpening, updateRoof, updateRoom, updateWall, wallLength,
} from './ops'
import { clearOverride, setOverride } from '../model/homes/overrides'
import { saveFile } from '../ui/save'
import { PanelSurface } from '../ui/motion'

type Tab = 'layout' | 'roof' | 'furniture' | 'file'

const TABS: Tab[] = ['layout', 'roof', 'furniture', 'file']

const CLADDINGS: CladdingZone[] = ['siding', 'board', 'metal', 'stucco', 'stone', 'panel', 'concrete']
const FLOORS: FloorZone[] = ['wood', 'tile', 'stone', 'concrete', 'carpet']
const ROOM_KINDS: RoomKind[] = ['living', 'kitchen', 'dining', 'bed', 'bath', 'hall', 'closet', 'garage', 'office', 'laundry', 'gym', 'entry']
const OPENING_KINDS: OpeningSpec['kind'][] = ['window', 'slider', 'door', 'pivot', 'garage', 'opening']
const ROOF_DIR_LABEL: Record<string, string> = { n: 'back', s: 'front', e: 'right', w: 'left', ns: 'ridge front–back', ew: 'ridge side–side' }
const NO_FURNITURE: FurnitureItem[] = []

export function EditorPanel({ engine, home, showModel, onToggleView, onClose, onToast }: {
  engine: Engine; home: HomeSpec; showModel: boolean; onToggleView: () => void; onClose: () => void; onToast: (m: string) => void
}) {
  const [initial] = useState(() => engine.spec?.id === home.id ? engine.spec : home)
  const [initialHistory] = useState(() => new History(initial))
  const history = useRef(initialHistory)
  const [spec, setSpec] = useState<HomeSpec>(initial)
  const [levelId, setLevelId] = useState(initial.levels[0].id)
  const present = useIsPresent()
  const [tool, setTool] = useState<Tool>('select')
  const [armed, setArmed] = useState<CatalogEntry | null>(null)
  const [ghost, setGhost] = useState<FurniturePreview | null>(null)
  const planTarget = useRef<PlanTarget>(null)
  const planFocus = useRef<(roomId: string) => void>(null)
  const editorTop = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState<Selection | null>(null)
  const [tab, setTab] = useState<Tab>('layout')
  const [canvasExpanded, setCanvasExpanded] = useState(false)
  const [proposal, setProposal] = useState<{ spec: HomeSpec; added: FurnitureItem[]; requested: number } | null>(null)
  const [furnishMessage, setFurnishMessage] = useState('')
  const rebuildTimer = useRef(0)
  const enginePreview = useRef<HomeSpec | null>(null)
  const bounds = useMemo(() => furnitureBounds(engine.lib.furn()), [engine])
  const [roomName, setRoomName] = useState<string | null>(null)

  // Preview the scene within a drag. Store one history entry when the pointer is released.
  const rebuild = useCallback((s: HomeSpec, immediate = false) => {
    window.clearTimeout(rebuildTimer.current)
    const update = () => { void engine.rebuild(s).catch(() => onToast('The 3D preview could not rebuild')) }
    if (immediate) update()
    else rebuildTimer.current = window.setTimeout(update, 140)
  }, [engine, onToast])

  const apply = useCallback((next: HomeSpec) => {
    enginePreview.current = null
    setProposal(null)
    setFurnishMessage('')
    history.current.push(next)
    setSpec(next)
    rebuild(next, true)
  }, [rebuild])

  const preview = useCallback((next: HomeSpec | null) => {
    if (!next && !enginePreview.current) return
    enginePreview.current = next
    rebuild(next ?? history.current.current, next === null)
  }, [rebuild])

  const restore = useCallback((s: HomeSpec) => {
    enginePreview.current = null
    setProposal(null)
    setFurnishMessage('')
    setArmed(null)
    setGhost(null)
    setSpec(s)
    setLevelId((id) => s.levels.some((l) => l.id === id) ? id : s.levels[0].id)
    setTool('select')
    setRoomName(null)
    setSel(null)
    rebuild(s, true)
  }, [rebuild])

  const undo = useCallback(() => { const s = history.current.undo(); if (s) restore(s) }, [restore])
  const redo = useCallback(() => { const s = history.current.redo(); if (s) restore(s) }, [restore])

  useEffect(() => {
    if (!present) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, select, textarea, [contenteditable]')) return
      if (!(e.metaKey || e.ctrlKey)) return
      const key = e.key.toLowerCase()
      if (key === 'z' || key === 'y') { e.preventDefault(); if (key === 'y' || e.shiftKey) redo(); else undo() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, present])

  useEffect(() => {
    if (!present) return
    return () => {
      window.clearTimeout(rebuildTimer.current)
      const current = history.current.current
      if (enginePreview.current && engine.spec?.id === home.id && engine.spec !== current) rebuild(current, true)
    }
  }, [engine, home.id, rebuild, present])

  const L = level(spec, levelId)
  const ctx = useMemo(() => placementContext(spec, L, bounds, engine), [spec, L, bounds, engine])
  const selectedRoom = sel?.kind === 'room' ? L.rooms.find((room) => room.id === sel.id) : undefined
  const selectedPiece = sel?.kind === 'furniture' ? ctx.items.find(({ item }) => item.id === sel.id) : undefined
  const selectedHint = selectedPiece && showModel ? ctx.inspect(selectedPiece.item) : undefined
  const activeEntry = tool === 'furniture' ? armed : null

  useLayoutEffect(() => {
    const top = editorTop.current
    const viewer = engine.canvas.parentElement
    if (!showModel || !present || !top || !viewer) return
    const fitStage = () => viewer.style.setProperty('--editor-model-top', `calc(var(--safe-t) + ${56 + top.offsetHeight + 6}px)`)
    const observer = new ResizeObserver(fitStage)
    fitStage()
    observer.observe(top)
    return () => {
      observer.disconnect()
      viewer.style.removeProperty('--editor-model-top')
    }
  }, [engine, present, showModel])

  useLayoutEffect(() => {
    if (!showModel || !present) return
    const snapshot = engine.nav.snapshot()
    const planLevel = engine.activePlanLevel
    const editingPlan = engine.nav.editingPlan
    engine.setEditingPlan(true)
    const frame = requestAnimationFrame(() => {
      engine.resize()
      const current = history.current.current
      const floor = level(current, levelId)
      const room = selectedRoom ?? (selectedPiece && roomOfPoint(floor, selectedPiece.item.x, selectedPiece.item.z, selectedPiece.item.type))
      focusModel(engine, floor, room)
    })
    return () => {
      cancelAnimationFrame(frame)
      engine.setEditingPlan(editingPlan)
      if (planLevel) engine.setPlanLevel(planLevel)
      engine.nav.restore(snapshot)
    }
    // Entering or leaving the 3D workspace owns the camera. Changing selections doesn't reset the user's view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, showModel, present])

  const cancelProposal = useCallback(() => {
    if (proposal) preview(null)
    setProposal(null)
    setFurnishMessage('')
  }, [preview, proposal])

  const select = (selection: Selection | null) => {
    if (selection?.id !== sel?.id || selection?.kind !== sel?.kind) {
      cancelProposal()
      setRoomName(null)
    }
    if (selection) setCanvasExpanded(false)
    if (selection?.kind === 'room' && tab === 'furniture') setTab('layout')
    setSel(selection)
  }

  const changeTool = (next: Tool) => {
    setTool(next)
    if (next !== 'furniture') { setArmed(null); setGhost(null) }
  }

  useEffect(() => {
    if (!present || (!activeEntry && !proposal)) return
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      cancelProposal()
      setTool('select')
      setArmed(null)
      setGhost(null)
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [activeEntry, cancelProposal, present, proposal])

  const chooseRoom = (id: string) => {
    const room = L.rooms.find((r) => r.id === id)
    select(room ? { kind: 'room', id } : null)
    changeTool('select')
    setTab('layout')
    if (room) {
      if (showModel) focusModel(engine, L, room)
      else requestAnimationFrame(() => requestAnimationFrame(() => planFocus.current?.(id)))
    }
  }

  const furnish = () => {
    if (!selectedRoom) return
    const result = furnishRoom(spec, L, selectedRoom, bounds, engine)
    if (!result.spec) { setFurnishMessage(result.message); return }
    setFurnishMessage('')
    setProposal(result)
    preview(result.spec)
  }

  const place = (entry: CatalogEntry, target: FurnitureTarget | null, commit: boolean) => {
    const candidate = target ? ctx.place(entry, target) : null
    if (!commit) { setGhost(candidate); return }
    setGhost(null)
    if (!candidate) return
    if (!candidate.valid) { onToast(candidate.hint); return }
    const next = addFurniture(spec, candidate.item)
    apply(next.spec)
    setCanvasExpanded(false)
    setSel({ kind: 'furniture', id: next.id })
    setTool('select')
    setArmed(null)
  }

  const modelTarget = (entry: CatalogEntry | null, x: number, y: number) => {
    const ray = stageRay(engine, x, y)
    if (entry && SURFACE_ITEMS.has(entry.type)) {
      const support = pickFurniture(ray, ctx)
      if (support) return { point: [support.point.x, support.point.z] as V2 }
    }
    return floorHit(ray, spec, L)
  }

  const catalogPoint = (entry: CatalogEntry, x: number, y: number, commit: boolean) => {
    const target = showModel
      ? document.elementFromPoint(x, y) === engine.canvas ? modelTarget(entry, x, y) : null
      : planTarget.current?.(x, y) ?? null
    place(entry, target, commit)
  }

  const modelTap = (x: number, y: number) => {
    if (activeEntry) { place(activeEntry, modelTarget(activeEntry, x, y), true); return }
    const ray = stageRay(engine, x, y)
    const picked = pickFurniture(ray, ctx)
    if (picked) { select({ kind: 'furniture', id: picked.item.id }); setTab('furniture'); return }
    const floor = floorHit(ray, spec, L)
    const room = floor && roomOfPoint(L, ...floor.point, '')
    select(room ? { kind: 'room', id: room.id } : null)
    if (room) setTab('layout')
  }

  const del = useCallback(() => {
    if (!sel) return
    if (sel.kind === 'wall') apply(deleteWall(spec, levelId, sel.id))
    else if (sel.kind === 'opening' && sel.wallId) apply(deleteOpening(spec, levelId, sel.wallId, sel.id))
    else if (sel.kind === 'furniture') apply(deleteFurniture(spec, sel.id))
    setSel(null)
  }, [sel, spec, levelId, apply])

  const rotate = (degrees: number) => {
    const f = selectedPiece?.item
    if (f) apply(updateFurniture(spec, f.id, { x: f.x, z: f.z, rot: (((f.rot ?? 0) + degrees) % 360 + 360) % 360 }))
  }

  const save = () => { setOverride(spec); onToast('Saved on this device — reopening this home shows your version') }

  const reset = () => {
    clearOverride(home.id)
    const s = clone(home)
    history.current = new History(s)
    restore(s)
    setSel(null)
    onToast('Back to the Cuby original')
  }

  const exportJson = async () => onToast(await saveFile(`${spec.id}-plan.json`, JSON.stringify(spec, null, 1)))

  const exportGlb = async () => {
    onToast('Preparing the 3D model…')
    const glb = new Uint8Array(await (await engine.exportGLB()).arrayBuffer())
    // .glb is not a savable type in the viewer: deliver it inside a zip.
    // fflate is imported on demand so it never lands in the editor chunk.
    const { zipSync } = await import('fflate')
    const zip = zipSync({ [`${spec.id}.glb`]: glb }, { level: 6 })
    onToast(await saveFile(`${spec.id}-3d-model.zip`, new Blob([zip as BlobPart], { type: 'application/zip' })))
  }

  const importJson = (f: File) => f.text().then((t) => {
    try {
      const s = JSON.parse(t) as HomeSpec
      if (!Array.isArray(s.levels) || !s.levels.length || !Array.isArray(s.roofs)) throw new Error('not a Cuby home')
      s.id = home.id
      apply(s); setLevelId(s.levels[0].id); onToast('Imported')
    } catch (e) { onToast('That file is not a Cuby home (' + (e as Error).message + ')') }
  })

  // ---------- inspector for the current selection
  const inspector = (() => {
    if (!sel) return <p className="ed-hint">{tool === 'select' ? 'Select an object to edit it. Drag a wall or an endpoint to reshape the plan.' : tool === 'wall' ? 'Tap to start a wall, tap again to finish each segment. Esc ends the chain.' : `Drag or tap on a wall to add a ${tool}.`}</p>
    if (sel.kind === 'wall') {
      const w = L.walls.find((x) => x.id === sel.id)
      if (!w) return null
      const len = wallLength(L, w)
      return (
        <div className="ed-props">
          <div className="ed-title">Wall · {len.toFixed(2)} m · {feetInches(len)}</div>
          <Row label="Thickness"><Range min={0.08} max={0.45} step={0.01} value={w.thickness ?? (w.outside ? 0.32 : 0.12)} onChange={(v) => apply(updateWall(spec, levelId, w.id, { thickness: v }))} unit="m" /></Row>
          <Row label="Exterior">
            <select value={w.outside ?? 'none'} onChange={(e) => apply(updateWall(spec, levelId, w.id, { outside: e.target.value === 'none' ? undefined : (e.target.value as 'left' | 'right') }))}>
              <option value="none">Interior wall</option><option value="right">Outside on the right</option><option value="left">Outside on the left</option>
            </select>
          </Row>
          {w.outside && (
            <Row label="Cladding">
              <select value={w.cladding ?? 'siding'} onChange={(e) => apply(updateWall(spec, levelId, w.id, { cladding: e.target.value as CladdingZone }))}>
                {CLADDINGS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Row>
          )}
          <div className="ed-buttons">
            <button onClick={() => { const r = splitWall(spec, levelId, w.id, 0.5); apply(r.spec); if (r.corner) setSel({ kind: 'corner', id: r.corner }) }}>Split</button>
            <button className="danger" onClick={del}>Delete wall</button>
          </div>
        </div>
      )
    }
    if (sel.kind === 'opening' && sel.wallId) {
      const w = L.walls.find((x) => x.id === sel.wallId)
      const o = w?.openings?.find((x) => x.id === sel.id)
      if (!w || !o) return null
      const up = (patch: Partial<OpeningSpec>) => apply(updateOpening(spec, levelId, w.id, o.id, patch))
      return (
        <div className="ed-props">
          <div className="ed-title">{o.kind} · {o.width.toFixed(2)} m wide</div>
          <Row label="Type">
            <select value={o.kind} onChange={(e) => { const k = e.target.value as OpeningSpec['kind']; up({ kind: k, sill: k === 'window' ? Math.max(o.sill, 0.6) : 0 }) }}>
              {OPENING_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </Row>
          <Row label="Width"><Range min={0.5} max={5} step={0.05} value={o.width} onChange={(v) => up({ width: v })} unit="m" /></Row>
          {o.kind === 'window' && <Row label="Sill"><Range min={0.1} max={1.8} step={0.05} value={o.sill} onChange={(v) => up({ sill: v })} unit="m" /></Row>}
          <Row label="Top"><Range min={1.6} max={3.6} step={0.05} value={o.head} onChange={(v) => up({ head: v })} unit="m" /></Row>
          {(o.kind === 'window' || o.kind === 'slider') && <Row label="Panes"><Range min={1} max={5} step={1} value={o.panes ?? 1} onChange={(v) => up({ panes: v })} /></Row>}
          <div className="ed-buttons"><button className="danger" onClick={del}>Delete</button></div>
        </div>
      )
    }
    if (sel.kind === 'room') {
      const r = L.rooms.find((x) => x.id === sel.id)
      if (!r) return null
      return (
        <div className="ed-props">
          <div className="ed-room-heading">
            <div className="ed-title">{r.name}</div>
            {!proposal && <button className="ed-primary" onClick={furnish}>Furnish room</button>}
          </div>
          {proposal && <div className="ed-proposal" aria-label="Room furnishing preview">
            <p role="status"><strong>Layout preview</strong><span>{proposal.added.length === proposal.requested
              ? `${proposal.added.length} suggested pieces` : `${proposal.added.length} of ${proposal.requested} suggested pieces fit`}</span></p>
            <button onClick={cancelProposal}>Cancel</button>
            <button className="ed-primary" onClick={() => apply(proposal.spec)}>Apply layout</button>
          </div>}
          {furnishMessage && <p className="ed-hint" role="status">{furnishMessage}</p>}
          <Row label="Name"><input value={roomName ?? r.name} onChange={(e) => setRoomName(e.target.value)} onBlur={() => { if (roomName !== null && roomName !== r.name) apply(updateRoom(spec, levelId, r.id, { name: roomName })); setRoomName(null) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></Row>
          <Row label="Use"><select value={r.kind} onChange={(e) => apply(updateRoom(spec, levelId, r.id, { kind: e.target.value as RoomKind }))}>{ROOM_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Row>
          <Row label="Floor"><select value={r.floor ?? 'wood'} onChange={(e) => apply(updateRoom(spec, levelId, r.id, { floor: e.target.value as FloorZone }))}>{FLOORS.map((k) => <option key={k}>{k}</option>)}</select></Row>
          <Row label="Ceiling"><select value={r.ceiling ?? 'flat'} onChange={(e) => apply(updateRoom(spec, levelId, r.id, { ceiling: e.target.value as 'flat' | 'vault' }))}><option value="flat">Flat</option><option value="vault">Vaulted</option></select></Row>
        </div>
      )
    }
    if (sel.kind === 'furniture') {
      const f = (spec.furniture ?? []).find((x) => x.id === sel.id)
      if (!f) return null
      const len = typeof f.p?.len === 'number' ? f.p.len : null
      return (
        <div className="ed-props">
          <div className="ed-piece-heading">
            <div className="ed-title">{catalogName(f.type)}</div>
            <button onClick={() => { select(null); setTab('furniture'); changeTool('select') }}>Browse catalog</button>
          </div>
          <div className="ed-finishes" aria-label="Furniture finishes">
            {itemFinishKinds(f, bounds.surfaces(f)).map((kind) => <div className="ed-finish" key={kind} role="group" aria-label={kind + ' finish'}>
              <span>{kind}</span>
              <div>
                <button aria-pressed={!f.p?.[`${kind}Finish`]} onClick={() => apply(updateFurniture(spec, f.id, { p: { [`${kind}Finish`]: '' } }))}>Original</button>
                {Object.entries(ITEM_FINISHES[kind]).map(([key, option]) => {
                  const tex = kind === 'fabric' ? 'fabric_weave' : kind === 'wood' ? INTERIOR_PALETTES[key].cabinet : null
                  return <button key={key} aria-pressed={f.p?.[`${kind}Finish`] === key} onClick={() => apply(updateFurniture(spec, f.id, { p: { [`${kind}Finish`]: key } }))}>
                    <i style={{ backgroundColor: option.color, backgroundImage: tex ? `url("${assetUrl(`tex/${tex}/color.webp`)}")` : undefined }} />{option.label}
                  </button>
                })}
              </div>
            </div>)}
          </div>
          {selectedHint?.warning && <p className="ed-hint ed-clearance" role="status">{selectedHint.hint}</p>}
          <div className="ed-buttons ed-piece-actions">
            {!WALL_HUNG.has(f.type) && <>
              <button aria-label="Rotate counterclockwise 90 degrees" onClick={() => rotate(-90)}>↶ 90°</button>
              <button aria-label="Rotate counterclockwise 15 degrees" onClick={() => rotate(-15)}>↶ 15°</button>
              <button aria-label="Rotate clockwise 15 degrees" onClick={() => rotate(15)}>15° ↷</button>
              <button aria-label="Rotate clockwise 90 degrees" onClick={() => rotate(90)}>90° ↷</button>
            </>}
            <button onClick={() => { const r = addFurniture(spec, { ...f, x: f.x + 0.5, z: f.z + 0.5 }); apply(r.spec); setSel({ kind: 'furniture', id: r.id }) }}>Duplicate</button>
            <button className="danger" onClick={del}>Delete</button>
          </div>
          {len !== null && <Row label="Length"><Range min={0.8} max={8} step={0.1} value={len} onChange={(v) => apply(updateFurniture(spec, f.id, { p: { len: v } }))} unit="m" /></Row>}
          {f.type === 'bed' && (
            <Row label="Size"><select value={(f.p?.size as string) ?? 'queen'} onChange={(e) => apply(updateFurniture(spec, f.id, { p: { size: e.target.value } }))}><option>twin</option><option>queen</option><option>king</option></select></Row>
          )}
        </div>
      )
    }
    if (sel.kind === 'corner') {
      const c = L.corners[sel.id]
      return <div className="ed-props"><div className="ed-title">Corner · x {c?.[0].toFixed(2)} · z {c?.[1].toFixed(2)}</div><p className="ed-hint">Drag it on the plan. Walls and rooms follow.</p></div>
    }
    return null
  })()

  return (
    <PanelSurface id="editor-panel" className={`editor glass ${showModel ? 'editor-model' : ''} ${tab === 'furniture' ? 'editor-catalog' : ''} ${canvasExpanded ? 'editor-wide-canvas' : ''}`} label="Floor plan editor" side="left">
      <div ref={editorTop} className="ed-top">
        <div className="drawer-head">
          <span className="ed-heading"><IconEdit size={16} /> Floor plan</span>
          <div className="ed-switch" role="group" aria-label="Editor view">
            <button aria-pressed={!showModel} onClick={() => { if (showModel) { setGhost(null); setCanvasExpanded(false); onToggleView() } }}>2D plan</button>
            <button aria-pressed={showModel} onClick={() => { if (!showModel) { setGhost(null); onToggleView() } }}>3D view</button>
          </div>
          <div className="ed-head-actions">
            <button onClick={undo} disabled={!history.current.canUndo} aria-label="Undo">↶</button>
            <button onClick={redo} disabled={!history.current.canRedo} aria-label="Redo">↷</button>
            <button onClick={onClose} aria-label="Close editor" data-panel-focus><IconClose /></button>
          </div>
        </div>
        <div className="ed-workspace">
          <div className="ed-tabs">
            {TABS.map((t) => <button key={t} className={tab === t ? 'on' : ''} aria-pressed={tab === t} onClick={() => {
              cancelProposal()
              if (t === 'furniture') select(null)
              setCanvasExpanded(false)
              setTab(t); changeTool('select')
            }}>{t}</button>)}
            {spec.levels.length > 1 && (
              <select className="ed-level" aria-label="Plan level" value={levelId} onChange={(e) => {
                const id = e.target.value
                setLevelId(id); select(null); changeTool('select')
                if (showModel) focusModel(engine, level(spec, id))
              }}>
                {spec.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            )}
          </div>
          <div className="ed-room-select">
            <select aria-label="Select room" value={selectedRoom?.id ?? ''} onChange={(e) => chooseRoom(e.target.value)}>
              <option value="">Room</option>
              {L.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
            </select>
          </div>
        </div>
      </div>
      <PlanCanvas spec={spec} levelId={levelId} tool={tool} selection={sel} onSelect={select}
        target={planTarget} focusRoom={planFocus} catalogPreview={showModel ? null : ghost} roomPreview={proposal?.added ?? NO_FURNITURE}
        inspectFurniture={ctx.inspect} onPlaceFurniture={(p) => { if (activeEntry) place(activeEntry, { point: p }, true) }}
        onAimFurniture={(p) => { if (activeEntry) place(activeEntry, p ? { point: p } : null, false) }}
        onChange={apply} onPreview={preview} onTool={changeTool} onDelete={del} onRotate={rotate} bounds={bounds}
        showTools={tab === 'layout'} roof={tab === 'roof'} />
      {showModel && present && <ModelFurnitureControls engine={engine} selected={selectedPiece} base={ctx.base}
        ghost={ghost} armed={!!activeEntry} onTap={modelTap} onLeave={() => setGhost(null)}
        expanded={canvasExpanded} onExpand={() => setCanvasExpanded((v) => !v)}
        onAim={(x, y) => { if (activeEntry) place(activeEntry, modelTarget(activeEntry, x, y), false) }}
        onFit={() => focusModel(engine, L, selectedRoom)}
        onRotate={(rot) => {
          if (selectedPiece) apply(updateFurniture(spec, selectedPiece.item.id, { rot, x: selectedPiece.item.x, z: selectedPiece.item.z }))
        }} />}
      <div className="ed-body">
        {tab === 'layout' && inspector}
        {tab === 'furniture' && (sel?.kind === 'furniture' ? inspector : <FurnitureCatalog
          library={engine.lib} armed={activeEntry?.type ?? null} onPoint={catalogPoint} onCancel={() => setGhost(null)}
          onArm={(entry) => { setArmed(entry); setGhost(null); setTool('furniture') }} />)}
        {tab === 'roof' && (
          <div>
            {spec.roofs.map((r) => (
              <div key={r.id} className="ed-props ed-roof">
                <div className="ed-title">{r.posts?.length ? 'Porch cover' : 'Roof'} · {r.kind}</div>
                <Row label="Shape"><select value={r.kind} onChange={(e) => apply(updateRoof(spec, r.id, { kind: e.target.value as 'shed' | 'gable' | 'flat', dir: e.target.value === 'gable' ? 'ns' : e.target.value === 'shed' ? 's' : r.dir }))}><option value="shed">Shed</option><option value="gable">Gable</option><option value="flat">Flat</option></select></Row>
                {r.kind !== 'flat' && (
                  <Row label="Slopes to"><select value={r.dir} onChange={(e) => apply(updateRoof(spec, r.id, { dir: e.target.value as typeof r.dir }))}>
                    {(r.kind === 'gable' ? ['ns', 'ew'] : ['n', 's', 'e', 'w']).map((d) => <option key={d} value={d}>{ROOF_DIR_LABEL[d]}</option>)}
                  </select></Row>
                )}
                <Row label="Eave"><Range min={2} max={8} step={0.05} value={r.eave} onChange={(v) => apply(updateRoof(spec, r.id, { eave: v, ridge: Math.max(v, r.ridge) }))} unit="m" /></Row>
                {r.kind !== 'flat' && <Row label="Peak"><Range min={r.eave} max={r.eave + 4} step={0.05} value={r.ridge} onChange={(v) => apply(updateRoof(spec, r.id, { ridge: v }))} unit="m" /></Row>}
                <Row label="Overhang"><Range min={0} max={1.5} step={0.05} value={Math.max(r.overhang.s, r.overhang.n)} onChange={(v) => apply(updateRoof(spec, r.id, { overhang: { n: r.overhang.n > 0 ? v : 0, s: r.overhang.s > 0 ? v : 0, e: r.overhang.e > 0 ? v : 0, w: r.overhang.w > 0 ? v : 0 } }))} unit="m" /></Row>
                <Row label="Solar"><Range min={0} max={8} step={1} value={r.solar?.cols ?? 0} onChange={(v) => apply(updateRoof(spec, r.id, { solar: v > 0 ? { rows: r.solar?.rows ?? 2, cols: v, fromTop: r.solar?.fromTop ?? 0.5 } : undefined }))} /></Row>
              </div>
            ))}
          </div>
        )}
        {tab === 'file' && (
          <div className="ed-file">
            <button className="primary" onClick={save}>Save on this device</button>
            <button onClick={exportGlb}>Save 3D model (.glb in a .zip)</button>
            <button onClick={exportJson}>Save plan file (.json)</button>
            <label className="ed-import">Open a plan file…<input type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f) }} /></label>
            <button className="danger" onClick={reset}>Reset to the Cuby original</button>
            <p className="ed-hint">Edits rebuild the 3D model live. The .glb opens in Blender, SketchUp, Rhino or any glTF viewer; the plan file re-opens here.</p>
          </div>
        )}
      </div>
    </PanelSurface>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <label className="ed-row"><span>{label}</span>{children}</label>
}

function Range({ value, min, max, step, onChange, unit }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; unit?: string }) {
  return (
    <span className="ed-range">
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <em>{step >= 1 ? value : value.toFixed(2)}{unit ? ` ${unit}` : ''}</em>
    </span>
  )
}
