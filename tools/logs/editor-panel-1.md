# editor-panel iter 1 (opencode-go/deepseek-v4.1-flash)

usage: {"input_tokens":19596,"output_tokens":13905,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.0112824,"allowance":0.00676944,"tokens":{"input":19596,"output":13905,"reasoning":8306,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/editor/EditorPanel.tsx ===
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Engine } from '../engine/Engine'
import type { CladdingZone, FloorZone, HomeSpec, OpeningSpec, RoomKind } from '../model/spec'
import { CATALOG } from '../furniture/catalog'
import { IconClose, IconEdit } from '../ui/icons'
import { PlanCanvas, type Selection, type Tool } from './PlanCanvas'
import {
  History, addFurniture, clone, deleteFurniture, deleteOpening, deleteWall, level, splitWall, updateFurniture, updateOpening, updateRoof, updateRoom, updateWall, wallLength,
} from './ops'
import { clearOverride, getOverride, setOverride } from '../model/homes/overrides'
import { saveFile } from '../ui/save'

type Tab = 'layout' | 'roof' | 'furniture' | 'file'

const TABS: Tab[] = ['layout', 'roof', 'furniture', 'file']

const TOOLS: { id: Tool; label: string }[] = [
  { id: 'select', label: 'Select' }, { id: 'wall', label: 'Wall' }, { id: 'window', label: 'Window' },
  { id: 'door', label: 'Door' }, { id: 'slider', label: 'Slider' }, { id: 'opening', label: 'Opening' },
]
const CLADDINGS: CladdingZone[] = ['siding', 'metal', 'stucco', 'stone', 'panel', 'concrete']
const FLOORS: FloorZone[] = ['wood', 'tile', 'stone', 'concrete', 'carpet']
const ROOM_KINDS: RoomKind[] = ['living', 'kitchen', 'dining', 'bed', 'bath', 'hall', 'closet', 'garage', 'office', 'laundry', 'gym', 'entry']
const OPENING_KINDS: OpeningSpec['kind'][] = ['window', 'slider', 'door', 'pivot', 'garage', 'opening']
const FURNITURE_GROUPS = ['Living', 'Kitchen', 'Dining', 'Bedroom', 'Bath', 'Outdoor', 'Decor', 'Lighting'] as const
const ROOF_DIR_LABEL: Record<string, string> = { n: 'back', s: 'front', e: 'right', w: 'left', ns: 'ridge front–back', ew: 'ridge side–side' }

export function EditorPanel({ engine, home, onClose, onToast }: { engine: Engine; home: HomeSpec; onClose: () => void; onToast: (m: string) => void }) {
  // cloning the spec is expensive, so it happens once in a state initialiser rather than on every render
  const [initial] = useState<HomeSpec>(() => clone(getOverride(home.id) ?? home))
  const history = useRef<History>(new History(initial))
  const [spec, setSpec] = useState<HomeSpec>(initial)
  const [levelId, setLevelId] = useState(initial.levels[0].id)
  const [tool, setTool] = useState<Tool>('select')
  const [ftype, setFtype] = useState<string>('sofa')
  const [sel, setSel] = useState<Selection | null>(null)
  const [tab, setTab] = useState<Tab>('layout')
  const [, bump] = useState(0)
  const rebuildTimer = useRef(0)

  // live 3D rebuild (debounced while dragging)
  const rebuild = useCallback((s: HomeSpec, immediate = false) => {
    window.clearTimeout(rebuildTimer.current)
    rebuildTimer.current = window.setTimeout(() => { void engine.rebuild(s) }, immediate ? 0 : 140)
  }, [engine])

  const apply = useCallback((next: HomeSpec, commit = true) => {
    if (commit) history.current.push(next); else history.current.replace(next)
    setSpec(next)
    rebuild(next, commit)
    bump((n) => n + 1)
  }, [rebuild])

  /** adopt a spec that already lives in history (undo / redo / reset) */
  const restore = useCallback((s: HomeSpec) => {
    setSpec(s)
    rebuild(s, true)
    bump((n) => n + 1)
  }, [rebuild])

  const undo = useCallback(() => { const s = history.current.undo(); if (s) restore(s) }, [restore])
  const redo = useCallback(() => { const s = history.current.redo(); if (s) restore(s) }, [restore])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  // when the editor opens on an edited home, make sure 3D shows the edited version
  useEffect(() => { if (getOverride(home.id)) rebuild(history.current.current, true) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const L = level(spec, levelId)

  const del = useCallback(() => {
    if (!sel) return
    if (sel.kind === 'wall') apply(deleteWall(spec, levelId, sel.id))
    else if (sel.kind === 'opening' && sel.wallId) apply(deleteOpening(spec, levelId, sel.wallId, sel.id))
    else if (sel.kind === 'furniture') apply(deleteFurniture(spec, sel.id))
    setSel(null)
  }, [sel, spec, levelId, apply])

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
      if (!Array.isArray(s.levels) || !Array.isArray(s.roofs)) throw new Error('not a Cuby home')
      s.id = home.id
      apply(s); setLevelId(s.levels[0].id); onToast('Imported')
    } catch (e) { onToast('That file is not a Cuby home (' + (e as Error).message + ')') }
  })

  // ---------- inspector for the current selection
  const inspector = useMemo(() => {
    if (!sel) return <p className="ed-hint">{tool === 'select' ? 'Tap a wall, window, room or piece of furniture to edit it. Drag corners to reshape the plan.' : tool === 'wall' ? 'Tap to start a wall, tap again to finish each segment. Esc ends the chain.' : `Tap on a wall to add a ${tool}.`}</p>
    if (sel.kind === 'wall') {
      const w = L.walls.find((x) => x.id === sel.id)
      if (!w) return null
      const len = wallLength(L, w)
      return (
        <div className="ed-props">
          <div className="ed-title">Wall · {len.toFixed(2)} m · {ftin(len)}</div>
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
          <div className="ed-title">Room</div>
          <Row label="Name"><input value={r.name} onChange={(e) => apply(updateRoom(spec, levelId, r.id, { name: e.target.value }), false)} onBlur={() => apply(spec)} /></Row>
          <Row label="Use"><select value={r.kind} onChange={(e) => apply(updateRoom(spec, levelId, r.id, { kind: e.target.value as RoomKind }))}>{ROOM_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Row>
          <Row label="Floor"><select value={r.floor ?? 'wood'} onChange={(e) => apply(updateRoom(spec, levelId, r.id, { floor: e.target.value as FloorZone }))}>{FLOORS.map((k) => <option key={k}>{k}</option>)}</select></Row>
          <Row label="Ceiling"><select value={r.ceiling ?? 'flat'} onChange={(e) => apply(updateRoom(spec, levelId, r.id, { ceiling: e.target.value as 'flat' | 'vault' }))}><option value="flat">Flat</option><option value="vault">Vaulted</option></select></Row>
        </div>
      )
    }
    if (sel.kind === 'furniture') {
      const f = (spec.furniture ?? []).find((x) => x.id === sel.id)
      if (!f) return null
      const rot = (d: number) => apply(updateFurniture(spec, f.id, { rot: (((f.rot ?? 0) + d) % 360 + 360) % 360 }))
      const len = typeof f.p?.len === 'number' ? f.p.len : null
      return (
        <div className="ed-props">
          <div className="ed-title">{CATALOG.find((c) => c.type === f.type)?.label ?? f.type}</div>
          <div className="ed-buttons">
            <button onClick={() => rot(-90)}>⟲ 90°</button><button onClick={() => rot(-15)}>⟲ 15°</button>
            <button onClick={() => rot(15)}>15° ⟳</button><button onClick={() => rot(90)}>90° ⟳</button>
          </div>
          {len !== null && <Row label="Length"><Range min={0.8} max={8} step={0.1} value={len} onChange={(v) => apply(updateFurniture(spec, f.id, { p: { len: v } }))} unit="m" /></Row>}
          {f.type === 'bed' && (
            <Row label="Size"><select value={(f.p?.size as string) ?? 'queen'} onChange={(e) => apply(updateFurniture(spec, f.id, { p: { size: e.target.value } }))}><option>twin</option><option>queen</option><option>king</option></select></Row>
          )}
          <div className="ed-buttons">
            <button onClick={() => { const r = addFurniture(spec, { ...f, x: f.x + 0.5, z: f.z + 0.5 }); apply(r.spec); setSel({ kind: 'furniture', id: r.id }) }}>Duplicate</button>
            <button className="danger" onClick={del}>Delete</button>
          </div>
        </div>
      )
    }
    if (sel.kind === 'corner') {
      const c = L.corners[sel.id]
      return <div className="ed-props"><div className="ed-title">Corner · x {c?.[0].toFixed(2)} · z {c?.[1].toFixed(2)}</div><p className="ed-hint">Drag it on the plan. Walls and rooms follow.</p></div>
    }
    return null
  }, [sel, spec, levelId, L, tool, apply, del])

  return (
    <aside className="editor glass" aria-label="Editor">
      <div className="drawer-head">
        <span><IconEdit size={16} /> Edit · {home.name}</span>
        <div className="ed-head-actions">
          <button onClick={undo} disabled={!history.current.canUndo} aria-label="Undo">↶</button>
          <button onClick={redo} disabled={!history.current.canRedo} aria-label="Redo">↷</button>
          <button onClick={onClose} aria-label="Close"><IconClose /></button>
        </div>
      </div>
      <div className="ed-tabs">
        {TABS.map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => { setTab(t); if (t !== 'furniture' && tool === 'furniture') setTool('select') }}>{t}</button>)}
        {spec.levels.length > 1 && (
          <select className="ed-level" value={levelId} onChange={(e) => { setLevelId(e.target.value); setSel(null) }}>
            {spec.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        )}
      </div>
      {tab === 'layout' && (
        <div className="ed-tools">
          {TOOLS.map((t) => <button key={t.id} className={tool === t.id ? 'on' : ''} onClick={() => setTool(t.id)}>{t.label}</button>)}
        </div>
      )}
      <div className="ed-canvas">
        <PlanCanvas spec={spec} levelId={levelId} tool={tool} furnitureType={ftype} selection={sel} onSelect={setSel} onChange={apply} onDelete={del} />
      </div>
      <div className="ed-body">
        {tab === 'layout' && inspector}
        {tab === 'furniture' && (
          <div>
            {sel?.kind === 'furniture' && inspector}
            <p className="ed-hint">{tool === 'furniture' ? `Tap the plan to place: ${CATALOG.find((c) => c.type === ftype)?.label}` : 'Pick a piece, then tap the plan to place it. Drag pieces to move them.'}</p>
            {FURNITURE_GROUPS.map((g) => (
              <div key={g} className="ed-cat">
                <div className="group-title">{g}</div>
                <div className="ed-chips">
                  {CATALOG.filter((c) => c.group === g).map((c) => (
                    <button key={c.type} className={tool === 'furniture' && ftype === c.type ? 'on' : ''} onClick={() => { setFtype(c.type); setTool('furniture') }}>{c.label}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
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
    </aside>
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

function ftin(m: number): string {
  const inches = Math.round(m / 0.0254)
  return `${Math.floor(inches / 12)}'${inches % 12}"`
}
=== END FILE ===