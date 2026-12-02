import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Engine } from '../engine/Engine'
import { ITEM_FINISHES, catalogItem, itemFinishKinds } from '../furniture/catalog'
import type { CatalogEntry } from '../furniture/catalog'
import { WALL_HUNG } from '../furniture/snap'
import { SURFACE_ITEMS } from '../model/lint'
import type { FurnitureItem, HomeSpec, LevelSpec } from '../model/spec'
import { FurnitureCatalog } from '../editor/FurnitureCatalog'
import { furnitureBounds } from '../editor/furnitureBounds'
import { catalogName, pickFurniture, placementContext, rotatedFurniture, stageRay } from '../editor/furnitureEditing'
import type { FurniturePreview } from '../editor/furnitureEditing'
import { FloorPicker, FurnitureStage } from '../editor/FurnitureStage'
import { addFurniture, deleteFurniture, updateFurniture } from '../editor/ops'
import { IconClose } from './icons'

const muteKey = 'cuby.furniture.muted'
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const touch = () => matchMedia('(pointer: coarse)').matches

class FurnitureSounds {
  private context?: AudioContext
  play(kind: 'pick' | 'drop' | 'rotate' | 'delete') {
    if (!navigator.userActivation?.hasBeenActive) return
    try {
      const audio = this.context ??= new AudioContext()
      void audio.resume().catch(() => {})
      const tone = audio.createOscillator()
      const volume = audio.createGain()
      const [from, to] = { pick: [540, 690], drop: [310, 170], rotate: [650, 470], delete: [380, 115] }[kind]
      const start = audio.currentTime
      tone.type = 'sine'
      tone.frequency.setValueAtTime(from, start)
      tone.frequency.exponentialRampToValueAtTime(to, start + 0.065)
      volume.gain.setValueAtTime(0.0001, start)
      volume.gain.exponentialRampToValueAtTime(0.055, start + 0.008)
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.095)
      tone.connect(volume).connect(audio.destination)
      tone.start(start)
      tone.stop(start + 0.1)
    } catch { /* Audio is optional on devices without WebAudio. */ }
  }
  dispose() { void this.context?.close().catch(() => {}) }
}

type Aim = { item: FurnitureItem; move: boolean; orient: boolean }
type Point = { x: number; y: number }
type Drag = { id: number; start: Point; aim: Aim; moving: boolean }
type PairPose = { angle: number; distance: number; center: Point }
type Pair = { start: PairPose; previous: PairPose; turn: number; owns: boolean; navigating: boolean }
type Props = {
  engine: Engine; spec: HomeSpec; level: LevelSpec
  canUndo: boolean; canRedo: boolean
  onStep: (direction: 'undo' | 'redo') => void
  onCommit: (spec: HomeSpec, settled?: Promise<void>) => Promise<void> | undefined
  onClose: () => void; onToast: (message: string) => void
}

const iconPaths = {
  left: 'M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-2',
  right: 'm15 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h2',
  move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  delete: 'M4 6h16m-14 0 1 14h10l1-14M9 6V3h6v3m-5 4v6m4-6v6',
  sound: 'M3 10h4l5-4v12l-5-4H3zm13-1a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12',
  muted: 'M3 10h4l5-4v12l-5-4H3zm13-1 5 6m0-6-5 6',
}

function BuyIcon({ name }: { name: keyof typeof iconPaths }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconPaths[name]} /></svg>
}

export function BuildBuy({ engine, spec, level, canUndo, canRedo, onStep, onCommit, onClose, onToast }: Props) {
  const [expanded, setExpanded] = useState(true)
  const [free, setFree] = useState(false)
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem(muteKey) === '1' } catch { return false } })
  const [selection, setSelection] = useState<string | null>(null)
  const [armed, setArmed] = useState<Aim | null>(null)
  const [candidate, setCandidate] = useState<FurniturePreview | null>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const sheetStart = useRef<number | null>(null)
  const stage = useRef<FurnitureStage | null>(null)
  const floors = useRef<FloorPicker | null>(null)
  const audio = useRef<FurnitureSounds | null>(null)
  const lastPoint = useRef<{ point: Point; aim: Aim } | null>(null)
  const alt = useRef(false)
  const visualRevision = useRef(0)
  const bounds = useMemo(() => furnitureBounds(engine.lib.furn()), [engine])
  const context = useMemo(() => placementContext(spec, level, bounds, engine, true), [spec, level, bounds, engine])
  const picked = selection ? context.items.find(({ item }) => item.id === selection) : undefined
  const selected = picked?.item
  const selectedY = picked?.baseY ?? (selected ? context.base(selected) : 0)
  const toolbarVisible = !!selected && !armed && !candidate && !(touch() && expanded)

  function sound(kind: Parameters<FurnitureSounds['play']>[0]) {
    if (!muted) (audio.current ??= new FurnitureSounds()).play(kind)
  }

  function clearPreview() {
    visualRevision.current++
    lastPoint.current = null
    setCandidate(null)
    stage.current?.show(null, 0, 0)
  }

  function preview(aim: Aim, point: Point, freeOverride = alt.current) {
    lastPoint.current = { point, aim }
    const surface = document.elementFromPoint(point.x, point.y)
    if (surface !== engine.canvas && !surface?.closest('.buy-item')) {
      stage.current?.show(null, 0, 0)
      setCandidate(null)
      return null
    }
    const ray = stageRay(engine, point.x, point.y)
    const support = SURFACE_ITEMS.has(aim.item.type) ? pickFurniture(ray, context) : null
    const target = support && support.item.id !== aim.item.id
      ? { point: [support.point.x, support.point.z] as [number, number], floor: support.point.y }
      : floors.current?.pick(engine, point.x, point.y)
    const result = target ? context.aim(aim.item, target, free || freeOverride, aim.orient) : null
    stage.current?.show(result, result ? context.base(result.item) : 0, target?.floor ?? level.elevation)
    setCandidate(result)
    return result
  }

  function place(aim: Aim, point: Point, override?: boolean) {
    const result = preview(aim, point, override)
    if (!result?.valid) {
      if (result) onToast(result.hint)
      clearPreview()
      return
    }
    let next: HomeSpec, id: string
    if (aim.move) {
      id = result.item.id
      next = updateFurniture(spec, id, result.item)
    } else ({ spec: next, id } = addFurniture(spec, result.item))
    lastPoint.current = null
    setCandidate(null)
    setArmed(null)
    setSelection(id)
    if (touch()) setExpanded(false)
    sound('drop')
    const revision = ++visualRevision.current
    const settle = stage.current?.drop(reduced())
    void onCommit(next, settle)?.finally(() => {
      if (visualRevision.current === revision) stage.current?.show(null, 0, 0)
    })
  }

  function rotate(item: FurnitureItem, degrees: number) {
    if (WALL_HUNG.has(item.type)) return
    const next = rotatedFurniture(item, degrees)
    const result = context.inspect(next)
    if (!result.valid) { onToast(result.hint); return }
    sound('rotate')
    void onCommit(updateFurniture(spec, item.id, next))
  }

  function arm(aim: Aim | null) {
    clearPreview()
    setArmed(aim)
    if (aim) {
      sound('pick')
      if (touch()) setExpanded(false)
    }
  }

  const handlers = useRef({ armed, selected, context, preview, place, rotate, clearPreview, sound, onStep, onClose, spec, onCommit })
  useLayoutEffect(() => {
    handlers.current = { armed, selected, context, preview, place, rotate, clearPreview, sound, onStep, onClose, spec, onCommit }
  })

  useLayoutEffect(() => {
    stage.current = new FurnitureStage(engine)
    engine.nav.setFurnitureGestures(true)
    return () => {
      engine.nav.setFurnitureGestures(false)
      stage.current?.dispose()
      stage.current = null
      audio.current?.dispose()
      audio.current = null
    }
  }, [engine])

  useLayoutEffect(() => {
    const picker = new FloorPicker(spec, level)
    floors.current = picker
    return () => { floors.current = null; picker.dispose() }
    // Furniture edits share the shell, so the floor BVH is kept through the edit.
  }, [spec.platforms, spec.levels, level]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    stage.current?.select(candidate ? undefined : selected, picked?.box, selectedY)
  }, [candidate, picked, selected, selectedY])

  useEffect(() => {
    if (!picked || !toolbarVisible) return
    const element = toolbar.current
    if (!element) return
    let width = 0, height = 0, panelW = 0, panelH = 0, sheetTop = 0
    const follow = () => {
      const { item, box } = picked
      engine.camera.updateMatrixWorld()
      const p = engine.project({ x: item.x, y: selectedY + box.max[1] * 0.85, z: item.z })
      if (p && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1) {
        const x = Math.max(8, Math.min(width - panelW - 8, (p.x + 1) * width / 2 - panelW / 2))
        const anchorY = (1 - p.y) * height / 2
        const above = anchorY - panelH - 17
        const y = Math.max(115, Math.min(sheetTop - panelH - 10, above >= 115 ? above : anchorY + 25))
        const transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
        if (element.style.transform !== transform) element.style.transform = transform
      }
      const visibility = p && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 ? 'visible' : 'hidden'
      if (element.style.visibility !== visibility) element.style.visibility = visibility
    }
    const measure = () => {
      width = engine.canvas.clientWidth
      height = engine.canvas.clientHeight
      panelW = element.offsetWidth
      panelH = element.offsetHeight
      sheetTop = sheet.current?.offsetTop ?? height
    }
    measure()
    const resize = new ResizeObserver(() => { measure(); follow() })
    resize.observe(engine.canvas)
    resize.observe(element)
    if (sheet.current) resize.observe(sheet.current)
    const stop = engine.observeSceneOverlay(follow)
    return () => { resize.disconnect(); stop() }
  }, [engine, picked, selectedY, toolbarVisible])

  useEffect(() => {
    const canvas = engine.canvas
    let drag: Drag | null = null
    let pair: Pair | null = null
    let frame = 0
    let pending: { at: Point; free: boolean } | null = null
    const fingers = new Map<number, Point>()
    const owned = new Set<number>()
    const point = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
    const hold = (e: PointerEvent) => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault() }
    const pairPose = () => {
      const [a, b] = fingers.values()
      if (!a || !b) return null
      return { angle: Math.atan2(b.y - a.y, b.x - a.x), distance: Math.hypot(b.x - a.x, b.y - a.y),
        center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
    }
    function cancelPreviewFrame() {
      cancelAnimationFrame(frame)
      frame = 0
      pending = null
    }
    function queuePreview(at: Point, free: boolean) {
      pending = { at, free }
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const input = pending
        pending = null
        const state = handlers.current
        const aim = drag?.moving ? drag.aim : state.armed
        if (!input || !aim || pair) return
        if (!drag) visualRevision.current++
        state.preview(aim, input.at, input.free || alt.current)
      })
    }

    function down(e: PointerEvent) {
      if (e.button !== 0) return
      cancelPreviewFrame()
      const state = handlers.current
      const at = point(e)
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, at)
        if (fingers.size > 1) {
          const pose = pairPose()
          pair = pose && { start: pose, previous: pose, turn: 0, owns: !!drag, navigating: false }
          if (drag) {
            if (e.isTrusted) canvas.setPointerCapture(e.pointerId)
            owned.add(e.pointerId)
            hold(e)
          }
          return
        }
      }
      const hit = state.armed ? null : pickFurniture(stageRay(engine, at.x, at.y), state.context)
      if (!state.armed && !hit) return
      if (hit) {
        setSelection(hit.item.id)
        if (touch()) setExpanded(false)
      }
      const aim = state.armed ?? { item: hit!.item, move: true, orient: true }
      drag = { id: e.pointerId, start: at, aim, moving: !aim.move || !!state.armed }
      visualRevision.current++
      owned.add(e.pointerId)
      if (e.isTrusted) canvas.setPointerCapture(e.pointerId)
      engine.nav.holdFurnitureDrag()
      hold(e)
      if (drag.moving) state.preview(aim, at, e.altKey || alt.current)
    }

    function move(e: PointerEvent) {
      const state = handlers.current
      const at = point(e)
      if (owned.has(e.pointerId)) hold(e)
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, at)
      if (pair) {
        const pose = pairPose()
        if (!pose) return
        const angle = pose.angle - pair.start.angle
        const degrees = Math.atan2(Math.sin(angle), Math.cos(angle)) * 180 / Math.PI
        const scaled = Math.abs(pose.distance / Math.max(1, pair.start.distance) - 1)
        const translated = Math.hypot(pair.start.center.x - pose.center.x, pair.start.center.y - pose.center.y)
        if (pair.owns && !drag?.moving && !pair.turn && (scaled > 0.14 || translated > 28)) pair.navigating = true
        pair.turn = !pair.navigating && Math.abs(degrees) >= 28 && scaled < 0.32 && translated < 40
          ? Math.round(degrees / 45) * 45 : 0
        if (pair.navigating) {
          engine.nav.orbitFurnitureGesture(pose.center.x - pair.previous.center.x, pose.center.y - pair.previous.center.y,
            pose.distance / Math.max(1, pair.previous.distance))
        }
        pair.previous = pose
        return
      }
      if (drag?.id === e.pointerId) {
        if (!drag.moving && Math.hypot(drag.start.x - at.x, drag.start.y - at.y) > 6) {
          drag.moving = true
          state.sound('pick')
        }
        if (drag.moving) queuePreview(at, e.altKey)
      } else if (!drag && state.armed && e.pointerType === 'mouse') {
        queuePreview(at, e.altKey)
      }
    }

    function up(e: PointerEvent) {
      const deliberate = e.type === 'pointerup'
      if (drag?.id === e.pointerId || pair) cancelPreviewFrame()
      if (owned.delete(e.pointerId)) hold(e)
      fingers.delete(e.pointerId)
      const state = handlers.current
      if (pair) {
        if (fingers.size < 2) {
          const turn = deliberate && pair.turn
          if (turn && state.armed && !state.armed.move) {
            const aim = { ...state.armed, item: rotatedFurniture(state.armed.item, turn), orient: false }
            setArmed(aim)
            state.sound('rotate')
          } else if (turn && state.selected) state.rotate(state.selected, turn)
          state.clearPreview()
          pair = null
          drag = null
        }
        return
      }
      if (drag?.id !== e.pointerId) return
      if (deliberate && drag.moving) state.place(drag.aim, point(e), e.altKey || alt.current)
      else if (!deliberate) state.clearPreview()
      drag = null
    }

    const intercept = engine.nav.interceptTap
    engine.nav.interceptTap = () => {
      setSelection(null)
      return true
    }

    function keys(e: KeyboardEvent) {
      const state = handlers.current
      if (e.key === 'Alt') {
        alt.current = e.type === 'keydown'
        const last = lastPoint.current
        if (last) state.preview(last.aim, last.point)
        return
      }
      if (e.type !== 'keydown' || e.defaultPrevented || e.target instanceof Element &&
          e.target.closest('input,textarea,select,[contenteditable]')) return
      const key = e.key.toLowerCase()
      if ((e.metaKey || e.ctrlKey) && (key === 'z' || key === 'y')) {
        e.preventDefault()
        state.clearPreview()
        state.onStep(e.shiftKey || key === 'y' ? 'redo' : 'undo')
      } else if (key === 'escape') {
        cancelPreviewFrame()
        if (state.armed || drag) { setArmed(null); drag = null; state.clearPreview() }
        else if (state.selected) setSelection(null)
        else state.onClose()
      } else if (key === 'r' && !e.repeat) {
        const degrees = e.shiftKey ? -45 : 45
        const active = drag?.moving ? drag.aim : lastPoint.current?.aim ?? state.armed
        if (active) {
          const aim = { ...active, item: rotatedFurniture(active.item, degrees), orient: false }
          if (drag?.moving) drag.aim = aim
          if (state.armed) setArmed(aim)
          const last = lastPoint.current
          if (last) state.preview(aim, last.point)
          state.sound('rotate')
        } else if (state.selected) state.rotate(state.selected, degrees)
      } else if ((key === 'delete' || key === 'backspace') && state.selected) {
        e.preventDefault()
        state.sound('delete')
        void state.onCommit(deleteFurniture(state.spec, state.selected.id))
        setSelection(null)
      }
    }

    function blur() {
      cancelPreviewFrame()
      alt.current = false
      drag = null
      pair = null
      fingers.clear()
      owned.clear()
      handlers.current.clearPreview()
    }

    canvas.addEventListener('pointerdown', down, true)
    canvas.addEventListener('pointermove', move, true)
    canvas.addEventListener('pointerup', up, true)
    canvas.addEventListener('pointercancel', up, true)
    canvas.addEventListener('lostpointercapture', up, true)
    window.addEventListener('keydown', keys)
    window.addEventListener('keyup', keys)
    window.addEventListener('blur', blur)
    return () => {
      cancelPreviewFrame()
      canvas.removeEventListener('pointerdown', down, true)
      canvas.removeEventListener('pointermove', move, true)
      canvas.removeEventListener('pointerup', up, true)
      canvas.removeEventListener('pointercancel', up, true)
      canvas.removeEventListener('lostpointercapture', up, true)
      window.removeEventListener('keydown', keys)
      window.removeEventListener('keyup', keys)
      window.removeEventListener('blur', blur)
      engine.nav.interceptTap = intercept
    }
  }, [engine])

  function catalogAim(entry: CatalogEntry): Aim {
    const cursor = lastPoint.current?.aim
    if (cursor && !cursor.move && cursor.item.type === entry.type) return cursor
    if (armed?.item.type === entry.type && !armed.move) return armed
    return { item: catalogItem(entry, [0, 0], level.id, 'catalog-preview'), move: false, orient: true }
  }

  const finishes = selected ? itemFinishKinds(selected, bounds.surfaces(selected)) : []
  return <>
    {selected && toolbarVisible && <div className="buy-item glass" ref={toolbar} aria-label="Selected furniture">
      <div className="buy-item-head"><strong>{selected.imported?.name ?? catalogName(selected.type)}</strong>
        <button aria-label="Deselect furniture" onClick={() => setSelection(null)}><IconClose size={15} /></button>
      </div>
      <div className="buy-item-actions" role="group" aria-label="Furniture actions">
        <button title="Rotate left (Shift+R)" aria-label="Rotate left 45 degrees" disabled={WALL_HUNG.has(selected.type)} onClick={() => rotate(selected, -45)}><BuyIcon name="left" /></button>
        <button title="Rotate right (R)" aria-label="Rotate right 45 degrees" disabled={WALL_HUNG.has(selected.type)} onClick={() => rotate(selected, 45)}><BuyIcon name="right" /></button>
        <button title="Move" aria-label="Move furniture" onClick={() => arm({ item: selected, move: true, orient: true })}><BuyIcon name="move" /></button>
        <button title="Duplicate" aria-label="Duplicate furniture" onClick={() => arm({ item: { ...selected, id: 'catalog-preview' }, move: false, orient: true })}><BuyIcon name="copy" /></button>
        <button title="Delete" aria-label="Delete furniture" onClick={() => {
          sound('delete')
          setSelection(null)
          void onCommit(deleteFurniture(spec, selected.id))
        }}><BuyIcon name="delete" /></button>
      </div>
      {finishes.map((kind) => <div className="buy-swatches" key={kind} role="group" aria-label={`${kind} finishes`}>
        <span>{kind}</span>
        {Object.entries(ITEM_FINISHES[kind]).map(([key, option]) =>
          <button title={option.label} aria-label={`${option.label} ${kind}`} key={key}
            aria-pressed={selected.p?.[`${kind}Finish`] === key}
            onClick={() => {
              if (selected.p?.[`${kind}Finish`] === key) return
              sound('pick')
              void onCommit(updateFurniture(spec, selected.id, { p: { [`${kind}Finish`]: key } }))
            }}><i style={{ backgroundColor: option.color }} /></button>)}
      </div>)}
    </div>}
    {candidate && <div className="buy-placement glass" role="status" data-valid={candidate.valid}>
      <i aria-hidden="true" />{candidate.hint}
    </div>}
    <section className="buy-tray glass" aria-label="Edit furniture and interior" ref={sheet} data-expanded={expanded}>
      <button className="buy-handle" aria-label={expanded ? 'Collapse furniture catalog' : 'Expand furniture catalog'} aria-expanded={expanded}
        onPointerDown={(e) => { sheetStart.current = e.clientY; if (e.nativeEvent.isTrusted) e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerCancel={() => { sheetStart.current = null }}
        onPointerUp={(e) => {
          if (sheetStart.current === null) return
          const delta = e.clientY - sheetStart.current
          if (Math.abs(delta) > 18) { setExpanded(delta < 0); return }
          sheetStart.current = null
        }}
        onClick={() => {
          if (sheetStart.current === null) setExpanded(!expanded)
          sheetStart.current = null
        }}><i /></button>
      <div className="buy-tray-head">
        <button className="buy-tray-title" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>Furniture</button>
        <div role="group" aria-label="Furniture history">
          <button aria-label="Undo furniture edit" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => { clearPreview(); onStep('undo') }}><BuyIcon name="left" /></button>
          <button aria-label="Redo furniture edit" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => { clearPreview(); onStep('redo') }}><BuyIcon name="right" /></button>
        </div>
        <button className="buy-grid" aria-pressed={free} title="Hold Alt to place without snapping" onClick={() => {
          setFree(!free)
          clearPreview()
        }}>{free ? 'Free place' : 'Snap to grid'}</button>
        <button title={muted ? 'Unmute furniture sounds' : 'Mute furniture sounds'} aria-label="Mute furniture sounds"
          aria-pressed={muted} onClick={() => {
            setMuted(!muted)
            try { localStorage.setItem(muteKey, muted ? '0' : '1') } catch { /* Private browsing can disable storage. */ }
          }}><BuyIcon name={muted ? 'muted' : 'sound'} /></button>
        <button className="buy-done" onClick={onClose}>Done</button>
      </div>
      {armed && <div className="buy-armed">
        <span>{armed.move ? 'Move' : 'Place'} {catalogName(armed.item.type).toLowerCase()} on the highlighted level</span>
        <button onClick={() => arm(null)}>Cancel</button>
      </div>}
      <div hidden={!expanded}>
        <FurnitureCatalog library={engine.lib} armed={armed?.item.type ?? null} onArm={(entry) => arm(catalogAim(entry))}
          onCancel={clearPreview} onPoint={(entry, x, y, commit, freeOverride) => {
            if (!lastPoint.current) { visualRevision.current++; engine.nav.holdFurnitureDrag(); if (!commit) sound('pick') }
            const aim = catalogAim(entry)
            if (commit) place(aim, { x, y }, freeOverride || alt.current)
            else preview(aim, { x, y }, freeOverride || alt.current)
          }} />
      </div>
    </section>
  </>
}
