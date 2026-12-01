import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Layer, Shape, Stage } from 'react-konva/lib/ReactKonvaCore.js'
import type { FurnitureItem, HomeSpec, LevelSpec, OpeningSpec, V2 } from '../model/spec'
import { pointInPoly } from '../builder/geo'
import { normalizeLevel } from '../builder/normalize'
import { wallFrames, wallThickness } from '../builder/walls'
import { snapAll, WALL_HUNG, worldPoint } from '../furniture/snap'
import { rect, unrot } from '../model/lint'
import { addOpening, level, nearestCorner, nearestWall, snap, splitWall, updateFurniture, updateOpening } from './ops'
import type { furnitureBounds } from './furnitureBounds'
import type { FurniturePreview, PlanTarget } from './furnitureEditing'
import { delta, distance, drawWall, facadeDimensions, lerp, openingPlacement, project, reshapeWalls, roomGeometry, wallAnchor, wallJunctions } from './planGeometry'
import type { WallAnchor } from './planGeometry'
import { drawPlan } from './planDrawing'
import { drawingBounds, snapToDrawing } from './drawingImport'
import type { DrawingUnderlay } from './drawingImport'
import type { PlanItem, PlanRoom, PlanView, Selection } from './planDrawing'

export type { Selection } from './planDrawing'
export type DrawingAction = 'calibrate' | 'move' | 'room' | 'lot' | 'slope'
export type Tool = 'select' | 'wall' | 'window' | 'door' | 'slider' | 'opening' | 'furniture' | 'room'
type OpeningTool = Extract<Tool, OpeningSpec['kind']>

const TOOLS: { id: Exclude<Tool, 'furniture'>; label: string }[] = [
  { id: 'select', label: 'Select' }, { id: 'wall', label: 'Wall' }, { id: 'door', label: 'Door' },
  { id: 'window', label: 'Window' }, { id: 'slider', label: 'Slider' }, { id: 'opening', label: 'Opening' },
  { id: 'room', label: 'Room' },
]

type Junctions = ReturnType<typeof wallJunctions>
type Placement = { wallId: string; at: number; width: number }
type Gesture =
  | { kind: 'press'; origin: V2; view: PlanView; hit: Selection | null; edit: boolean; pan: boolean; base: HomeSpec; joins: Junctions; furnitureOrigin?: [number, number, number]; drawingOrigin?: V2; rotate?: boolean; moved: boolean }
  | { kind: 'pinch'; meters: V2; span: number; scale: number }
type PaletteDrag = { id: number; tool: OpeningTool; origin: V2; moved: boolean }

interface Props {
  spec: HomeSpec
  levelId: string
  tool: Tool
  target: React.RefObject<PlanTarget | null>
  focusRoom: React.RefObject<((roomId: string) => void) | null>
  catalogPreview: FurniturePreview | null
  roomPreview: FurnitureItem[]
  inspectFurniture: (item: FurnitureItem) => FurniturePreview
  onPlaceFurniture: (p: V2) => void
  onAimFurniture: (p: V2 | null) => void
  bounds: ReturnType<typeof furnitureBounds>
  selection: Selection | null
  onSelect: (selection: Selection | null) => void
  onTool: (tool: Tool) => void
  onChange: (spec: HomeSpec) => void
  onPreview: (spec: HomeSpec | null) => void
  onDelete: () => void
  onRotate: (degrees: number) => void
  showTools: boolean
  highlightGrid?: boolean
  roof: boolean
  drawing?: DrawingUnderlay
  drawingAction: DrawingAction | null
  drawingPoints: V2[]
  onDrawingPoint: (p: V2) => void
  onDrawingMove: (p: V2) => void
  onDrawingCancel: () => void
  fitVersion: number
  site: boolean
}

const toWorld = (p: V2, v: PlanView): V2 => [(p[0] - v.x) / v.scale, (p[1] - v.y) / v.scale]
const limitScale = (scale: number) => Math.max(0.08, Math.min(260, scale))
const isOpening = (tool: Tool): tool is OpeningTool => tool === 'door' || tool === 'window' || tool === 'slider' || tool === 'opening'
const sameSelection = (a: Selection | null, b: Selection | null) => a?.id === b?.id && a?.kind === b?.kind
const angle = (x: number, z: number) => Math.atan2(x, z) * 180 / Math.PI

function hitTest(L: LevelSpec, items: PlanItem[], rooms: PlanRoom[], p: V2, u: number): Selection | null {
  const corner = nearestCorner(L, p, Math.min(0.52, 8 * u))
  if (corner) return { kind: 'corner', id: corner }
  const wall = nearestWall(L, p)
  if (wall && wall.dist <= wallThickness(wall.wall) / 2 + 5 * u) {
    const opening = wall.wall.openings?.find((o) => Math.abs(wall.at - o.at) < o.width / 2)
    if (opening) return { kind: 'opening', id: opening.id, wallId: wall.wall.id }
  }
  for (const { item, box } of items.toReversed()) {
    const [x, z] = unrot(p[0] - item.x, p[1] - item.z, item.rot ?? 0)
    const margin = Math.min(0.09, u * 2)
    if (x >= box.min[0] - margin && x <= box.max[0] + margin && z >= box.min[2] - margin && z <= box.max[2] + margin) {
      return { kind: 'furniture', id: item.id }
    }
  }
  if (wall && wall.dist <= wallThickness(wall.wall) / 2 + 5 * u) return { kind: 'wall', id: wall.wall.id }
  const room = rooms.find(({ poly }) => pointInPoly(...p, poly))
  return room ? { kind: 'room', id: room.room.id } : null
}

function editJunction(spec: HomeSpec, L: LevelSpec, id: string, joints: Junctions) {
  let next = spec
  for (const [wallId, corners] of joints) {
    const t = corners.get(id)
    if (t !== undefined) next = splitWall(next, L.id, wallId, t, id).spec
  }
  return next
}

export function PlanCanvas(props: Props) {
  const { spec, levelId, tool, selection, bounds, onChange, onSelect, onPreview, onTool } = props
  const { drawing, drawingAction, drawingPoints, site } = props
  const wrap = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const view = useRef<PlanView>({ x: 0, y: 0, scale: 20 })
  const [camera, renderCamera] = useState(view.current)
  const [preview, setPreview] = useState<HomeSpec | null>(null)
  const pending = useRef<HomeSpec | null>(null)
  const [hover, setHover] = useState<Selection | null>(null)
  const [chain, setChain] = useState<WallAnchor | null>(null)
  const [end, setEnd] = useState<V2 | null>(null)
  const [drawingHover, setDrawingHover] = useState<V2 | null>(null)
  const [placement, setPlacement] = useState<Placement | null>(null)
  const [context, setContext] = useState<V2 | null>(null)
  const touches = useRef(new Map<number, V2>())
  const gesture = useRef<Gesture | null>(null)
  const palette = useRef<PaletteDrag | null>(null)
  const suppressClick = useRef(false)
  const hold = useRef(0)
  const committed = useRef(spec)
  const longPressed = useRef(false)

  const displayed = preview ?? spec
  const L = level(displayed, levelId)
  const normalized = useMemo(() => normalizeLevel(L), [L])
  const frames = useMemo(() => wallFrames(normalized, []), [normalized])
  const wallIds = useMemo(() => new Set(L.walls.map((w) => w.id)), [L])
  const joints = useMemo(() => wallJunctions(L, frames, wallIds), [L, frames, wallIds])
  const rooms = useMemo(() => roomGeometry(L), [L])
  const dimensions = useMemo(() => facadeDimensions(frames, rooms), [frames, rooms])
  const items = useMemo(() => {
    const authored = (displayed.furniture ?? []).filter((f) => (f.level ?? displayed.levels[0].id) === L.id)
    const snapped = snapAll(authored, () => normalized, (item) => {
      const { min, max } = bounds(item)
      return { minX: min[0], maxX: max[0], minZ: min[2], maxZ: max[2] }
    })
    return snapped.map((item) => ({ item, box: bounds(item) }))
  }, [displayed, L.id, normalized, bounds])
  const selectedPiece = selection?.kind === 'furniture' ? items.find(({ item }) => item.id === selection.id) : undefined
  const selectedHint = selectedPiece ? props.inspectFurniture(selectedPiece.item) : undefined
  const collision = selectedHint?.warning ?? false
  const rotationPoint = selectedPiece && !WALL_HUNG.has(selectedPiece.item.type) ? worldPoint(
    selectedPiece.item, (selectedPiece.box.min[0] + selectedPiece.box.max[0]) / 2, selectedPiece.box.min[2] - 26 / camera.scale,
  ) : null
  const rotationPixel = rotationPoint ? [camera.x + rotationPoint[0] * camera.scale, camera.y + rotationPoint[1] * camera.scale] as V2 : null

  useLayoutEffect(() => {
    props.target.current = (x, y) => {
      const el = wrap.current
      if (!el || !el.clientWidth || !el.clientHeight) return null
      const r = el.getBoundingClientRect()
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null
      return { point: toWorld([x - r.left, y - r.top], view.current) }
    }
    return () => { props.target.current = null }
  }, [props.target])

  const setView = (next: PlanView) => { view.current = next; renderCamera(next) }
  const fitData = useRef({ L, displayed, items, rooms, drawing, site })
  fitData.current = { L, displayed, items, rooms, drawing, site }
  const fit = (width: number, height: number, roomId?: string) => {
    const { L: target, displayed: home, items: placed, rooms: spaces, drawing: underlay, site: lotMode } = fitData.current
    const points = spaces.find(({ room }) => room.id === roomId)?.poly ?? Object.values(target.corners)
    const fallback = [...placed.flatMap((f) => rect(f.item, f.box)), ...(home.platforms ?? []).flatMap((p) => p.poly)]
    const guide = underlay ? drawingBounds(underlay) : lotMode ? home.site.boundary ?? [] : []
    const coords = !roomId && guide.length ? guide : points.length > 1 ? points : [...points, ...fallback]
    if (!coords.length) { setView({ x: width / 2, y: height / 2, scale: 45 }); return }
    const xs = coords.map((p) => p[0]), ys = coords.map((p) => p[1])
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    const padX = guide.length && !roomId ? 36 : 66
    const padY = guide.length && !roomId ? 52 : 104
    const s = Math.min(72, limitScale(Math.min((width - padX) / Math.max(1, x1 - x0), (height - padY) / Math.max(1, y1 - y0))))
    setView({ scale: s, x: width / 2 - (x0 + x1) * s / 2, y: height / 2 - (y0 + y1) * s / 2 })
  }

  useLayoutEffect(() => {
    props.focusRoom.current = (roomId) => {
      const el = wrap.current
      if (el?.clientWidth && el.clientHeight) fit(el.clientWidth, el.clientHeight, roomId)
    }
    return () => { props.focusRoom.current = null }
  }, [props.focusRoom])

  useLayoutEffect(() => {
    const el = wrap.current!
    let previous = { width: 0, height: 0 }
    const resize = () => {
      const width = el.clientWidth, height = el.clientHeight
      if (width < 20 || height < 20 || (previous.width === width && previous.height === height)) return
      if (!previous.width) fit(width, height)
      else setView({ ...view.current, x: view.current.x + (width - previous.width) / 2, y: view.current.y + (height - previous.height) / 2 })
      previous = { width, height }
      setSize(previous)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [levelId, site, drawing?.image, props.fitVersion])

  useLayoutEffect(() => {
    if (committed.current === spec) return
    committed.current = spec
    // A simultaneous undo or inspector edit invalidates an active drag's starting spec.
    if (gesture.current?.kind === 'press') gesture.current = null
    if (pending.current) {
      pending.current = null
      setPreview(null)
    }
  }, [spec])

  useEffect(() => {
    setChain(null); setEnd(null); setPlacement(null); setContext(null); setHover(null); setDrawingHover(null)
  }, [tool, levelId, drawingAction, site])

  useEffect(() => {
    const el = wrap.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const p: V2 = [e.clientX - r.left, e.clientY - r.top]
      zoom(p, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.035 : 0.0016)))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('wheel', wheel); window.clearTimeout(hold.current) }
  }, [])

  const cancelPreview = () => {
    if (!pending.current) return
    pending.current = null
    setPreview(null)
    onPreview(null)
  }

  function zoom(p: V2, factor: number) {
    const anchor = toWorld(p, view.current)
    const scale = limitScale(view.current.scale * factor)
    setView({ x: p[0] - scale * anchor[0], y: p[1] - scale * anchor[1], scale })
  }

  function location(e: { clientX: number; clientY: number }): V2 {
    const r = wrap.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }

  function openingAt(p: V2, kind: OpeningTool): Placement | null {
    const w = nearestWall(L, p)
    if (!w || w.dist > Math.max(0.35, Math.min(0.8, 14 / view.current.scale))) return null
    const fit = openingPlacement(L, w.wall, w.at, kind, joints.get(w.wall.id))
    return fit ? { wallId: w.wall.id, ...fit } : null
  }

  function placeOpening(target: Placement, kind: OpeningTool) {
    const { spec: next, id } = addOpening(spec, levelId, target.wallId, target.at, kind)
    onChange(next)
    onTool('select')
    onSelect({ kind: 'opening', id, wallId: target.wallId })
    setPlacement(null)
  }

  function tracePoint(p: V2): V2 {
    if (drawingAction === 'room') {
      const corner = nearestCorner(L, p, Math.min(0.65, 11 / view.current.scale))
      if (corner) return L.corners[corner]
    }
    if (drawingAction === 'lot' || drawingAction === 'room') return snapToDrawing(drawing, p, Math.min(0.35, 8 / view.current.scale)) ?? p
    return p
  }

  function tracedWallAnchor(p: V2) {
    const guide = snapToDrawing(drawing, p, Math.min(0.35, 8 / view.current.scale))
    return wallAnchor(L, p, Math.min(0.65, 11 / view.current.scale), chain?.point, guide)
  }

  function tap(hit: Selection | null, p: V2) {
    if (drawingAction) {
      if (drawingAction !== 'move') props.onDrawingPoint(tracePoint(p))
      return
    }
    if (site) return
    if (tool === 'select') { onSelect(hit); return }
    if (tool === 'wall') {
      const candidate = tracedWallAnchor(p)
      if (!chain) setChain(candidate)
      else {
        const next = drawWall(spec, L.id, chain, candidate)
        if (!next) return
        onChange(next.spec)
        setChain(next.end)
      }
      setEnd(null)
    } else if (tool === 'furniture') {
      props.onPlaceFurniture(p)
    } else if (isOpening(tool)) {
      const target = openingAt(p, tool)
      if (target) placeOpening(target, tool)
    }
  }

  function editDrag(g: Extract<Gesture, { kind: 'press' }>, p: V2) {
    const hit = g.hit!
    const start = toWorld(g.origin, g.view)
    const [dx, dz] = delta(p, start)
    const baseLevel = level(g.base, levelId)
    let next = g.base
    if (hit.kind === 'corner' || hit.kind === 'wall') {
      const wall = baseLevel.walls.find((w) => hit.kind === 'wall' && w.id === hit.id)
      const ids = wall ? [wall.a, wall.b] : [hit.id]
      const points = Object.fromEntries(ids.map((id) => {
        const c = baseLevel.corners[id]
        return [id, [c[0] + snap(dx), c[1] + snap(dz)] as V2]
      }))
      next = reshapeWalls(g.base, baseLevel, g.joins, points)
    } else if (hit.kind === 'furniture') {
      // Preserve the grabbed point even when the authored pose was snapped by the builder.
      const origin = g.furnitureOrigin!
      if (g.rotate) {
        const turn = angle(p[0] - origin[0], p[1] - origin[1]) - angle(start[0] - origin[0], start[1] - origin[1])
        next = updateFurniture(g.base, hit.id, { x: origin[0], z: origin[1], rot: ((Math.round((origin[2] + turn) / 5) * 5) % 360 + 360) % 360 })
      } else {
        next = updateFurniture(g.base, hit.id, { x: snap(origin[0] + dx), z: snap(origin[1] + dz), rot: origin[2] })
      }
    } else if (hit.kind === 'opening') {
      const w = baseLevel.walls.find((w) => w.id === hit.wallId)!
      const o = w.openings!.find(({ id }) => id === hit.id)!
      const a = baseLevel.corners[w.a], b = baseLevel.corners[w.b]
      const at = o.at + project(a, b, p).at - project(a, b, start).at
      const target = openingPlacement(baseLevel, w, at, o, g.joins.get(w.id))
      if (target) next = updateOpening(g.base, levelId, w.id, o.id, { at: target.at })
    }
    if (next === g.base) {
      cancelPreview()
      return
    }
    pending.current = next
    setPreview(next)
    if (hit.kind !== 'furniture') onPreview(next)
  }

  function pointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button > 2 || (e.pointerType === 'mouse' && e.button === 2)) return
    const rotate = !drawingAction && !site && tool === 'select' && selectedPiece && e.target instanceof HTMLElement && !!e.target.closest('.plan-rotate')
    if (!rotate && e.target instanceof HTMLElement && e.target.closest('button')) return
    const p = location(e)
    wrap.current!.focus({ preventScroll: true })
    // Synthetic pointer events exercise the same path and have no browser-owned capture.
    if (e.nativeEvent.isTrusted) e.currentTarget.setPointerCapture(e.pointerId)
    touches.current.set(e.pointerId, p)
    window.clearTimeout(hold.current)
    setContext(null)
    longPressed.current = false
    const [a, b] = [...touches.current.values()]
    if (b) {
      cancelPreview()
      gesture.current = { kind: 'pinch', meters: toWorld(lerp(a, b, 0.5), view.current), span: Math.max(1, distance(a, b)), scale: view.current.scale }
      return
    }
    const hit = rotate ? selection : !drawingAction && !site && tool === 'select' ? hitTest(L, items, rooms, toWorld(p, view.current), 1 / view.current.scale) : null
    const wall = selection?.kind === 'wall' ? L.walls.find(({ id }) => id === selection.id) : undefined
    const handle = hit?.kind === 'corner' && (hit.id === wall?.a || hit.id === wall?.b)
    const edit = e.button === 0 && !!hit && hit.kind !== 'room' && (e.pointerType === 'mouse' || sameSelection(hit, selection) || handle)
    const base = edit && hit.kind === 'corner' ? editJunction(spec, L, hit.id, joints) : spec
    const f = hit?.kind === 'furniture' ? items.find(({ item }) => item.id === hit.id)?.item : null
    const baseLevel = level(base, levelId)
    const joins = base === spec ? joints : wallJunctions(baseLevel, wallFrames(normalizeLevel(baseLevel), []), new Set(baseLevel.walls.map((w) => w.id)))
    gesture.current = {
      kind: 'press', origin: p, view: view.current, hit, edit, pan: e.button === 1 || tool === 'select' || !!drawing || site, base, joins,
      drawingOrigin: e.button === 0 && drawingAction === 'move' ? drawing?.centre : undefined,
      furnitureOrigin: f ? [f.x, f.z, f.rot ?? 0] : undefined, moved: false, rotate: !!rotate,
    }
    if (e.pointerType !== 'mouse' && hit && !rotate) hold.current = window.setTimeout(() => {
      longPressed.current = true
      onSelect(hit)
      setContext(p)
    }, 550)
  }

  function pointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const p = location(e)
    const g = gesture.current
    if (g && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, p)
      if (g.kind === 'pinch') {
        const [a, b] = [...touches.current.values()]
        if (!b) return
        const mid = lerp(a, b, 0.5)
        const scale = limitScale(g.scale * distance(a, b) / g.span)
        setView({ x: mid[0] - g.meters[0] * scale, y: mid[1] - g.meters[1] * scale, scale })
      } else if (!longPressed.current && (g.moved || distance(p, g.origin) > 4)) {
        window.clearTimeout(hold.current)
        if (!g.moved && g.edit) onSelect(g.hit)
        g.moved = true
        if (g.drawingOrigin) {
          const [dx, dz] = delta(toWorld(p, g.view), toWorld(g.origin, g.view))
          props.onDrawingMove([g.drawingOrigin[0] + dx, g.drawingOrigin[1] + dz])
        } else if (g.edit) editDrag(g, toWorld(p, g.view))
        else if (g.pan) {
          const [dx, dy] = delta(p, g.origin)
          setView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy })
        }
      }
      return
    }
    if (e.pointerType !== 'mouse' || e.target instanceof HTMLElement && e.target.closest('button')) return
    const world = toWorld(p, view.current)
    if (drawingAction) {
      if (drawingAction !== 'move') setDrawingHover(tracePoint(world))
      return
    }
    if (site) return
    if (tool === 'furniture') props.onAimFurniture(world)
    if (tool === 'wall') setEnd(tracedWallAnchor(world).point)
    if (isOpening(tool)) setPlacement(openingAt(world, tool))
    if (tool === 'select') {
      const hit = hitTest(L, items, rooms, world, 1 / view.current.scale)
      if (!sameSelection(hit, hover)) setHover(hit)
    }
  }

  function pointerEnd(e: ReactPointerEvent<HTMLDivElement>, canceled = false) {
    if (!touches.current.delete(e.pointerId)) return
    window.clearTimeout(hold.current)
    const g = gesture.current
    if (g?.kind === 'pinch' && touches.current.size > 0) return
    gesture.current = null
    if (canceled) { cancelPreview(); return }
    if (pending.current) {
      const next = pending.current
      pending.current = null
      setPreview(null)
      onChange(next)
    } else if (g?.kind === 'press' && g.rotate && !g.moved) {
      props.onRotate(15)
    } else if (g?.kind === 'press' && !g.moved && !longPressed.current && e.button === 0) {
      const p = toWorld(location(e), view.current)
      tap(g.hit, p)
    }
  }

  function paletteMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const drag = palette.current
    if (!drag || drag.id !== e.pointerId) return
    const p = location(e)
    if (distance(p, drag.origin) > 5) drag.moved = true
    if (drag.moved) setPlacement(openingAt(toWorld(p, view.current), drag.tool))
  }

  function paletteEnd(e: ReactPointerEvent<HTMLButtonElement>, canceled = false) {
    const drag = palette.current
    if (!drag || drag.id !== e.pointerId) return
    palette.current = null
    setPlacement(null)
    if (!drag.moved) return
    suppressClick.current = true
    const p = location(e)
    if (canceled || p[0] < 0 || p[1] < 0 || p[0] > size.width || p[1] > size.height) return
    const target = openingAt(toWorld(p, view.current), drag.tool)
    if (target) placeOpening(target, drag.tool)
  }

  const ghosts = props.roomPreview.map((item) => ({ item, box: bounds(item), warning: false }))
  if (props.catalogPreview) ghosts.push(props.catalogPreview)
  const scene = { spec: displayed, level: L, rooms, items, ghosts, frames, highlightGrid: props.highlightGrid,
    dimensions: props.showTools && !props.roomPreview.length ? dimensions : [], wallIds, selection, hover, view: camera, ...size,
    chain: chain?.point ?? null, end, opening: placement, collision, roof: props.roof,
    drawing, drawingAction, drawingPoints, drawingHover, site }
  const canDelete = selection && ['wall', 'opening', 'furniture'].includes(selection.kind)
  const cursor = drawingAction === 'move' ? 'move' : drawingAction || tool !== 'select' ? 'crosshair' : hover && hover.kind !== 'room' ? 'move' : 'grab'

  return <>
    {props.showTools && <div className="ed-tools" aria-label="Plan tools">
      {TOOLS.map(({ id, label }) => <button key={id} className={tool === id && (!drawingAction || drawingAction === 'room') ? 'on' : ''} aria-pressed={tool === id && (!drawingAction || drawingAction === 'room')}
        title={isOpening(id) ? `Drag a ${label.toLowerCase()} onto a wall or select this tool and tap a wall` : undefined}
        onPointerDown={(e) => {
          suppressClick.current = false
          if (!isOpening(id) || e.button !== 0) return
          if (e.nativeEvent.isTrusted) e.currentTarget.setPointerCapture(e.pointerId)
          palette.current = { id: e.pointerId, tool: id, origin: location(e), moved: false }
        }}
        onPointerMove={paletteMove} onPointerUp={(e) => paletteEnd(e)} onPointerCancel={(e) => paletteEnd(e, true)}
        onClick={() => { if (!suppressClick.current) { onSelect(null); onTool(id) } suppressClick.current = false }}>
        {label}
      </button>)}
    </div>}
    <div className="ed-canvas">
      <div ref={wrap} className="plan-viewport" role="region" aria-label={site ? '2D site plan' : '2D floor plan'} tabIndex={0}
        style={{ cursor }}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={(e) => pointerEnd(e)}
        onPointerCancel={(e) => pointerEnd(e, true)} onLostPointerCapture={(e) => pointerEnd(e, true)}
        onPointerLeave={() => { setHover(null); setEnd(null); setPlacement(null); setDrawingHover(null); if (tool === 'furniture') props.onAimFurniture(null) }}
        onDoubleClick={() => { setChain(null); setEnd(null) }}
        onContextMenu={(e) => {
          e.preventDefault()
          if (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType === 'touch') return
          if (drawingAction) { props.onDrawingCancel(); return }
          if (site) return
          const p = location(e)
          if (tool !== 'select') { setChain(null); setEnd(null); onTool('select'); return }
          const hit = hitTest(L, items, rooms, toWorld(p, view.current), 1 / view.current.scale)
          if (hit) { onSelect(hit); setContext(p) }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && (drawingAction || tool !== 'select' || context)) {
            e.preventDefault()
            e.stopPropagation()
            cancelPreview()
            props.onAimFurniture(null)
            gesture.current = null
            setContext(null)
            onTool('select')
          }
          if ((e.key === 'Delete' || e.key === 'Backspace') && canDelete) { e.preventDefault(); props.onDelete() }
        }}>
        {size.width > 0 && <Stage width={size.width} height={size.height} listening={false}>
          <Layer listening={false}>
            <Shape perfectDrawEnabled={false} sceneFunc={(ctx) => drawPlan(ctx._context, scene)} />
          </Layer>
        </Stage>}
        <div className="plan-view-tools" aria-label="Plan view controls">
          <button title="Zoom out" aria-label="Zoom out" onClick={() => zoom([size.width / 2, size.height / 2], 1 / 1.35)}>−</button>
          <button title="Fit plan" aria-label="Fit plan" onClick={() => fit(size.width, size.height)}>Fit</button>
          <button title="Zoom in" aria-label="Zoom in" onClick={() => zoom([size.width / 2, size.height / 2], 1.35)}>+</button>
        </div>
        {rotationPixel && tool === 'select' && !site && !drawingAction && <button className="plan-rotate" type="button" aria-label="Rotate furniture" title="Drag to rotate"
          style={{ left: rotationPixel[0], top: rotationPixel[1] }} onClick={(e) => { if (e.detail === 0) props.onRotate(15) }}>↻</button>}
        {(props.catalogPreview || collision) && <span className={`plan-warning ${props.catalogPreview && !props.catalogPreview.warning ? 'clear' : ''}`}
          role="status">{props.catalogPreview?.hint ?? selectedHint?.hint}</span>}
        {context && canDelete && <div className="plan-context glass" style={{ left: Math.max(4, Math.min(context[0], size.width - 160)), top: Math.max(4, Math.min(context[1], size.height - 44)) }}>
          {selection.kind === 'furniture' && <button onClick={() => { props.onRotate(15); setContext(null) }}>Rotate 15°</button>}
          <button onClick={() => { props.onDelete(); setContext(null) }}>Delete</button>
        </div>}
      </div>
    </div>
  </>
}
