import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useIsPresent } from 'motion/react'
import type { Engine } from '../engine/Engine'
import { INTERIOR_PALETTES, textureSetImage } from '../engine/materials'
import type { CladdingZone, FloorZone, FurnitureItem, HomeSpec, HotspotSpec, OpeningSpec, RoomKind, V2 } from '../model/spec'
import { ITEM_FINISHES, itemFinishKinds } from '../furniture/catalog'
import type { CatalogEntry } from '../furniture/catalog'
import { SURFACE_ITEMS } from '../model/lint'
import { roomOfPoint } from '../layout/room'
import { updatePlanGeometry } from '../model/planHome'
import { WALL_HUNG } from '../furniture/snap'
import { HotspotMarkers } from '../ui/Hotspots'
import { HOTSPOT_KINDS, hotspotImage, hotspotLink, readHotspots } from '../model/hotspots'
import { IconClose, IconEdit } from '../ui/icons'
import { PlanCanvas, type DrawingAction, type Selection, type Tool } from './PlanCanvas'
import { furnitureBounds } from './furnitureBounds'
import { catalogEntryKey, FurnitureCatalog } from './FurnitureCatalog'
import { ArchPlanInput } from './ArchPlanInput'
import { furnishRooms } from '../layout/furnish'
import { ModelFurnitureControls } from './ModelFurnitureControls'
import { catalogName, floorHit, focusModel, furnishRoom, pickFurniture, placementContext, stageRay } from './furnitureEditing'
import type { FurniturePreview, FurnitureTarget, PlanTarget } from './furnitureEditing'
import { distance, feetInches } from './planGeometry'
import { addTracedRoom, blankPlan, calibrateDrawing, newCollectionHome, openDrawing, validTrace } from './drawingImport'
import type { DrawingUnderlay } from './drawingImport'
import { addLevel, deleteRoof, drawRoof, moveLevel, orderedLevels, setDimension } from './drafting'
import draftingStyles from './drafting.css?inline'
import { refreshWallRooms } from './roomDetection'
import {
  History, addFurniture, clone, deleteFurniture, deleteOpening, deleteWall, level, splitWall, updateFurniture, updateOpening, updateRoof, updateRoom, updateWall, wallLength,
} from './ops'
import { clearOverride, isCustomHome } from '../model/homes/overrides'
import { saveFile } from '../ui/save'
import { PanelSurface } from '../ui/motion'
import { ExportMenu } from '../ui/ExportMenu'
import type { ExportOptions } from '../export/geometry'

type Tab = 'layout' | 'levels' | 'site' | 'roof' | 'furniture' | 'hotspots' | 'file'

const TABS: Tab[] = ['layout', 'levels', 'site', 'roof', 'furniture', 'hotspots', 'file']

const CLADDINGS: CladdingZone[] = ['siding', 'board', 'batten', 'metal', 'stucco', 'stone', 'panel', 'concrete']
const FLOORS: FloorZone[] = ['wood', 'tile', 'stone', 'concrete', 'carpet']
const ROOM_KINDS: RoomKind[] = ['living', 'kitchen', 'dining', 'bed', 'bath', 'hall', 'closet', 'garage', 'office', 'laundry', 'gym', 'entry']
const OPENING_KINDS: OpeningSpec['kind'][] = ['window', 'slider', 'door', 'pivot', 'garage', 'opening']
const ROOF_DIR_LABEL: Record<string, string> = { n: 'back', s: 'front', e: 'right', w: 'left', ns: 'ridge front–back', ew: 'ridge side–side' }
const NO_FURNITURE: FurnitureItem[] = []

function FinishSwatch({ color, texture }: { color: string; texture: string | null }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const swatch = ref.current
    if (!swatch || !texture) return
    let active = true
    let url: string | undefined
    void textureSetImage(texture, 'color').then((blob) => {
      if (!active) return
      url = URL.createObjectURL(blob)
      swatch.style.backgroundImage = `url("${url}")`
    }).catch(() => {})
    return () => {
      active = false
      swatch.style.backgroundImage = ''
      if (url) URL.revokeObjectURL(url)
    }
  }, [texture])
  return <i ref={ref} style={{ backgroundColor: color }} />
}

export function newBuildPlan(source: HomeSpec): HomeSpec {
  const blank = blankPlan(source)
  return {
    ...blank, levels: blank.levels.map((l) => ({ ...l, autoRooms: true })),
    views: [{ id: 'lot', name: 'Lot', mode: 'orbit', pos: [14, 18, 20], target: [0, 0, 0], fov: 45 }],
  }
}

export function EditorPanel({ engine, home, sharedHistory, onHistoryChange, showModel, onToggleView, onClose, onToast, onSaveHome,
  newBuild, showCoach, onDismissCoach, exportFinishes, exportOptions }: {
  engine: Engine; home: HomeSpec; showModel: boolean; onToggleView: () => void; onClose: () => void; onToast: (m: string) => void; onSaveHome: (home: HomeSpec, isNew: boolean) => Promise<boolean>
  sharedHistory?: History
  onHistoryChange?: (history: History) => void
  newBuild?: boolean
  showCoach?: boolean
  onDismissCoach?: () => void
  embedded?: boolean
  exportFinishes?: HomeSpec['finishes']
  exportOptions?: ExportOptions
}) {
  const [initialHistory] = useState(() => sharedHistory ?? new History(engine.spec?.id === home.id ? engine.spec : home))
  const initial = initialHistory.current
  const history = useRef(initialHistory)
  const [spec, setSpec] = useState<HomeSpec>(initial)
  const [levelId, setLevelId] = useState(initial.levels[0].id)
  const present = useIsPresent()
  const [hotspotId, setHotspotId] = useState<string>()
  const [placingHotspot, setPlacingHotspot] = useState(false)
  const [tool, setTool] = useState<Tool>('select')
  const [armed, setArmed] = useState<CatalogEntry | null>(null)
  const [ghost, setGhost] = useState<FurniturePreview | null>(null)
  const planTarget = useRef<PlanTarget>(null)
  const planFocus = useRef<(roomId: string) => void>(null)
  const editorTop = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState<Selection | null>(null)
  const [tab, setTab] = useState<Tab>('layout')
  const [roofToRedraw, setRoofToRedraw] = useState<string>()
  const [drawings, setDrawings] = useState<Record<string, DrawingUnderlay | undefined>>({})
  const [drawingSettings, setDrawingSettings] = useState(false)
  const [drawingAction, setDrawingAction] = useState<DrawingAction | null>(null)
  const [drawingPoints, setDrawingPoints] = useState<V2[]>([])
  const [fitVersion, setFitVersion] = useState(0)
  const [traceDraft, setTraceDraft] = useState(!!newBuild)
  const [homeName, setHomeName] = useState('')
  const [importingSweetHome, setImportingSweetHome] = useState(false)
  const originalHistory = useRef<History | null>(null)
  const upload = useRef(0)
  const calibrationFeet = useRef<HTMLInputElement>(null)
  const calibrationInches = useRef<HTMLInputElement>(null)
  const siteMode = tab === 'site'
  const drawingKey = siteMode ? 'site' : `floor:${levelId}`
  const drawing = drawings[drawingKey]
  const traceOnly = traceDraft && !newBuild
  const [canvasExpanded, setCanvasExpanded] = useState(false)
  const [proposal, setProposal] = useState<{ spec: HomeSpec; added: FurnitureItem[]; requested: number } | null>(null)
  const [furnishMessage, setFurnishMessage] = useState('')
  const [furnishingRooms, setFurnishingRooms] = useState(false)
  const [wholeFurnishMessage, setWholeFurnishMessage] = useState('')
  const rebuildTimer = useRef(0)
  const enginePreview = useRef<HomeSpec | null>(null)
  const bounds = useMemo(() => furnitureBounds(engine.lib.furn()), [engine])
  const [roomName, setRoomName] = useState<string | null>(null)

  // Preview the scene within a drag. Store one history entry when the pointer is released.
  const rebuild = useCallback((s: HomeSpec, immediate = false) => {
    window.clearTimeout(rebuildTimer.current)
    if (originalHistory.current) return
    const update = () => { void engine.rebuild(s, newBuild ? s.finishes : undefined).catch(() => onToast('The 3D preview could not rebuild')) }
    if (immediate) update()
    else rebuildTimer.current = window.setTimeout(update, 140)
  }, [engine, onToast, newBuild])

  const apply = useCallback((next: HomeSpec) => {
    enginePreview.current = null
    setProposal(null)
    setFurnishMessage('')
    setWholeFurnishMessage('')
    history.current.push(next)
    if (!originalHistory.current) onHistoryChange?.(history.current)
    setSpec(next)
    rebuild(next, true)
  }, [rebuild, onHistoryChange])

  const preview = useCallback((next: HomeSpec | null) => {
    if (!next && !enginePreview.current) return
    enginePreview.current = next
    rebuild(next ?? history.current.current, next === null)
  }, [rebuild])

  const restore = useCallback((s: HomeSpec) => {
    enginePreview.current = null
    setProposal(null)
    setFurnishMessage('')
    setWholeFurnishMessage('')
    setArmed(null)
    setGhost(null)
    setSpec(s)
    setPlacingHotspot(false)
    setLevelId((id) => s.levels.some((l) => l.id === id) ? id : s.levels[0].id)
    setTool('select')
    setRoomName(null)
    setSel(null)
    setDrawingAction(null)
    setDrawingPoints([])
    rebuild(s, true)
  }, [rebuild])

  const step = useCallback((direction: 'undo' | 'redo') => {
    const s = history.current[direction]()
    if (!s) return
    if (!originalHistory.current) onHistoryChange?.(history.current)
    restore(s)
  }, [restore, onHistoryChange])
  const undo = useCallback(() => step('undo'), [step])
  const redo = useCallback(() => step('redo'), [step])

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
  const floors = orderedLevels(spec)
  const floorIndex = floors.indexOf(L)
  const ctx = useMemo(() => placementContext(spec, L, bounds, engine), [spec, L, bounds, engine])
  const selectedRoom = sel?.kind === 'room' ? L.rooms.find((room) => room.id === sel.id) : undefined
  const selectedPiece = sel?.kind === 'furniture' ? ctx.items.find(({ item }) => item.id === sel.id) : undefined
  const selectedHint = selectedPiece && showModel ? ctx.inspect(selectedPiece.item) : undefined
  const activeEntry = tool === 'furniture' ? armed : null
  const hotspots = spec.hotspots ?? []
  const selectedHotspot = hotspots.find(({ id }) => id === hotspotId)
  const changeHotspot = (id: string, patch?: Partial<HotspotSpec>) => {
    apply({ ...spec, hotspots: patch ? hotspots.map((spot) => spot.id === id ? { ...spot, ...patch } : spot)
      : hotspots.filter((spot) => spot.id !== id) })
  }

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
    if (selection) { setCanvasExpanded(false); setDrawingSettings(false) }
    if (selection?.kind === 'room' && tab === 'furniture') setTab('layout')
    setSel(selection)
  }

  const startDrawingAction = (action: DrawingAction | null) => {
    setDrawingAction(action)
    setDrawingPoints([])
    if (action) setSel(null)
  }

  const changeTool = (next: Tool) => {
    startDrawingAction(next === 'room' ? 'room' : null)
    if (next !== 'select') setDrawingSettings(false)
    setTool(next)
    if (next !== 'furniture') { setArmed(null); setGhost(null) }
  }

  const chooseLevel = (id: string, home = spec) => {
    setLevelId(id)
    select(null)
    changeTool('select')
    setDrawingSettings(false)
    if (showModel) focusModel(engine, level(home, id))
  }

  const createLevel = (copy: boolean) => {
    const next = addLevel(spec, copy ? L.id : undefined)
    apply(next.spec)
    chooseLevel(next.id, next.spec)
  }

  const reorderLevel = (direction: -1 | 1) => {
    const next = moveLevel(spec, L.id, direction)
    if (!next) { onToast('Move would disconnect an existing stair.'); return }
    apply(next)
    if (showModel) focusModel(engine, level(next, L.id))
  }

  const beginRoof = (id?: string) => {
    setRoofToRedraw(id)
    select(null)
    setFitVersion((n) => n + 1)
    changeTool('roof')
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

  const furnishAll = async () => {
    if (furnishingRooms) return
    cancelProposal()
    setFurnishingRooms(true)
    setWholeFurnishMessage('')
    try {
      const result = await furnishRooms(spec, bounds, () => new Promise<void>((resolve) => window.setTimeout(resolve, 0)))
      if (history.current.current !== spec || !editorTop.current) return
      if (result.added) apply(result.home)
      const furnished = result.rooms.filter((room) => room.placed.length).length
      const skipped = result.rooms.length - furnished
      const note = skipped ? ` ${skipped} ${skipped === 1 ? 'room needs' : 'rooms need'} more clear floor space.` : ''
      setWholeFurnishMessage(result.added ? `Furnished ${furnished} ${furnished === 1 ? 'room' : 'rooms'}.${note}` :
        skipped ? 'No suggested furniture fits with the available clearance.' : 'All rooms with usable floor space already have furniture.')
    } catch {
      setWholeFurnishMessage('The furniture layout could not be finished.')
    } finally {
      setFurnishingRooms(false)
    }
  }

  const loadArchPlan = (next: HomeSpec) => {
    apply(next)
    setLevelId(next.levels[0].id)
    changeTool('select')
    select(null)
    setFitVersion((n) => n + 1)
    onDismissCoach?.()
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
    if (tab === 'hotspots') {
      if (!placingHotspot) return
      const anchor = engine.placeHotspot(x, y, L)
      if (!anchor) { onToast('Tap a visible surface to place the hotspot.'); return }
      const id = crypto.randomUUID()
      apply({ ...spec, hotspots: [...hotspots, { ...anchor, id, kind: 'info', title: 'New hotspot', body: '' }] })
      setPlacingHotspot(false)
      setHotspotId(id)
      return
    }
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
    if (sel.kind === 'wall') apply(refreshWallRooms(deleteWall(spec, levelId, sel.id), levelId))
    else if (sel.kind === 'opening' && sel.wallId) apply(deleteOpening(spec, levelId, sel.wallId, sel.id))
    else if (sel.kind === 'furniture') apply(deleteFurniture(spec, sel.id))
    else if (sel.kind === 'dimension') apply(setDimension(spec, levelId, null, Number(sel.id)))
    setSel(null)
  }, [sel, spec, levelId, apply])

  const rotate = (degrees: number) => {
    const f = selectedPiece?.item
    if (f) apply(updateFurniture(spec, f.id, { x: f.x, z: f.z, rot: (((f.rot ?? 0) + degrees) % 360 + 360) % 360 }))
  }

  const changeDrawing = (patch: Partial<DrawingUnderlay>) => {
    setDrawings((all) => all[drawingKey] ? { ...all, [drawingKey]: { ...all[drawingKey], ...patch } } : all)
  }

  const importDrawing = async (file: File) => {
    const request = ++upload.current
    try {
      const next = await openDrawing(file)
      if (request !== upload.current) return
      setDrawings((all) => ({ ...all, [drawingKey]: next }))
      changeTool('select')
      select(null)
      setDrawingSettings(true)
    } catch (error) {
      if (request === upload.current) onToast(error instanceof Error && !(error instanceof DOMException)
        ? error.message : 'The drawing could not be opened.')
    }
  }

  const beginBlank = () => {
    cancelProposal()
    originalHistory.current = history.current
    const next = blankPlan(spec)
    history.current = new History(next)
    if (drawing) setDrawings((all) => ({ ...all, 'floor:ground': drawing }))
    setTraceDraft(true)
    restore(next)
    setFitVersion((n) => n + 1)
  }

  const discardBlank = () => {
    if (!originalHistory.current) return
    history.current = originalHistory.current
    originalHistory.current = null
    setTraceDraft(false)
    restore(history.current.current)
  }

  const setSlope = (patch: Partial<NonNullable<HomeSpec['site']['slope']>>) => {
    apply({ ...spec, site: { ...spec.site, slope: { toward: 0, grade: 0.08, ...spec.site.slope, ...patch } } })
  }

  const finishTrace = () => {
    if (drawingAction === 'room') {
      const result = addTracedRoom(spec, levelId, drawingPoints)
      if (!result) { onToast('Trace at least three room corners with no crossing edges.'); return }
      apply(result.spec)
      select({ kind: 'room', id: result.id })
      changeTool('select')
    } else if (drawingAction === 'lot') {
      if (!validTrace(drawingPoints)) { onToast('Trace at least three lot corners with no crossing edges.'); return }
      apply({ ...spec, site: { ...spec.site, boundary: drawingPoints } })
      startDrawingAction(null)
    }
  }

  const drawingPoint = (p: V2) => {
    const [first, second] = drawingPoints
    if (drawingAction === 'calibrate' || drawingAction === 'slope') {
      if (second) return
      if (!first) { setDrawingPoints([p]); return }
      if (distance(first, p) < 0.015) return
      if (drawingAction === 'calibrate') setDrawingPoints([first, p])
      else {
        const toward = Math.atan2(p[0] - first[0], p[1] - first[1]) * 180 / Math.PI
        setSlope({ toward: (toward + 360) % 360 })
        startDrawingAction(null)
      }
      return
    }
    if (drawingAction !== 'lot' && drawingAction !== 'room') return
    if (first && drawingPoints.length >= 3 && distance(first, p) < 0.1) { finishTrace(); return }
    if (drawingPoints.length === 64) { onToast('Close the outline before adding more corners.'); return }
    const last = drawingPoints.at(-1)
    if (!last || distance(last, p) >= 0.1) setDrawingPoints([...drawingPoints, p])
  }

  const save = async () => {
    onToast(await onSaveHome(spec, false) ? 'Saved on this device.' : 'The home could not be saved on this device.')
  }

  const applyScale = () => {
    if (!drawing || drawingPoints.length !== 2) return
    const feet = Number(calibrationFeet.current?.value)
    const inches = Number(calibrationInches.current?.value)
    const [a, b] = drawingPoints
    const next = calibrateDrawing(drawing, a, b, feet, inches)
    if (!next) { onToast('Enter a positive distance with inches below 12, or choose points farther apart.'); return }
    changeDrawing(next)
    startDrawingAction(null)
    setFitVersion((n) => n + 1)
  }

  const saveNew = async () => {
    if (traceDraft && !spec.levels.some((l) => l.walls.length || l.rooms.length)) {
      onToast(newBuild ? 'Draw a wall or room before saving the home.' : 'Trace a wall or room before saving the home.')
      return
    }
    const authoredDraft = newBuild && spec.views.some((v) => v.id === 'hero')
    const next = newCollectionHome(newBuild ? updatePlanGeometry(spec, false) : spec,
      homeName.trim() || (authoredDraft ? spec.name : newBuild ? 'My new home' : traceOnly ? 'My traced home' : `${spec.name} copy`),
      traceDraft && !newBuild)
    if (!await onSaveHome(next, true)) onToast('The home could not be saved on this device.')
  }

  const reset = async () => {
    if (!await clearOverride(home.id)) { onToast('The saved home could not be reset.'); return }
    const s = clone(home)
    history.current = new History(s)
    onHistoryChange?.(history.current)
    restore(s)
    setSel(null)
    onToast('Back to the Cuby original')
  }

  const exportArch = async () => {
    try {
      const { homeToArch } = await import('../model/arch')
      const { arch } = homeToArch(spec)
      onToast(await saveFile(`${spec.id}.arch`, arch))
    } catch { onToast('The .arch plan could not be saved.') }
  }

  const importArch = async (file: File) => {
    try {
      const { archToHome, prepareImportedPlan } = await import('../model/arch')
      const imported = archToHome(await file.text(), spec.id)
      if (!imported.home) {
        onToast(imported.diagnostics.find(({ severity }) => severity === 'error')?.message ?? 'The text plan could not be opened.')
        return
      }
      loadArchPlan(prepareImportedPlan(imported.home, spec))
      onToast('Text plan imported')
    } catch { onToast('The text plan could not be opened.') }
  }

  const exportJson = async () => onToast(await saveFile(`${spec.id}-plan.json`, JSON.stringify(spec, null, 1)))

  const openSweetHome = async (file: File) => {
    setImportingSweetHome(true)
    try {
      if (file.size > 128 * 1024 * 1024) throw new Error('Choose a Sweet Home 3D file up to 128 MB.')
      const { importSweetHome } = await import('./sweetHomeImport')
      const imported = importSweetHome(new Uint8Array(await file.arrayBuffer()), file.name, spec)
      if (!await onSaveHome(imported, true)) onToast('The imported home could not be saved on this device.')
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'The Sweet Home 3D file could not be opened.')
    } finally {
      setImportingSweetHome(false)
    }
  }

  const saveSweetHome = async () => {
    try {
      const { exportSweetHome } = await import('./sweetHomeExport')
      const archive = exportSweetHome(spec, bounds, engine.ground)
      const name = spec.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim() || 'Cuby home'
      onToast(await saveFile(name + '.sh3d', new Blob([archive as BlobPart], { type: 'application/zip' })))
    } catch {
      onToast('The Sweet Home 3D file could not be saved.')
    }
  }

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
      if (s.hotspots !== undefined) s.hotspots = readHotspots(s.hotspots, s.levels)
      loadArchPlan(s); onToast('Imported')
    } catch (e) { onToast('That file is not a Cuby home (' + (e as Error).message + ')') }
  })

  // ---------- inspector for the current selection
  const inspector = (() => {
    if (!sel && tool === 'measure' && L.dimensions?.length) return <div className="ed-props ed-draft-inspector">
      <p className="ed-hint">Tap two points. Pin the dimension to keep it with this floor.</p>
      <Row label="Pinned dimensions"><select value="" onChange={(e) => {
        if (!e.target.value) return
        select({ kind: 'dimension', id: e.target.value })
        changeTool('select')
      }}>
        <option value="">Choose dimension</option>
        {L.dimensions.map((dim, index) => <option key={index} value={index}>
          {dim.text || feetInches(distance(dim.a, dim.b))} · {index + 1}
        </option>)}
      </select></Row>
    </div>
    if (!sel) return <p className="ed-hint">{tool === 'select' ? 'Select an object to edit it. Drag a wall or an endpoint to reshape the plan.'
      : tool === 'wall' ? 'Tap to start a wall, then tap to aim and finish each segment. Enter a length for exact sizing.'
      : tool === 'measure' ? 'Tap two points. Pin the dimension to keep it with this floor.'
      : `Drag or tap on a wall to add a ${tool}.`}</p>
    if (sel.kind === 'wall') {
      const w = L.walls.find((x) => x.id === sel.id)
      if (!w) return null
      const len = wallLength(L, w)
      return (
        <div className="ed-props">
          <div className="ed-title">Wall · {len.toFixed(2)} m · {feetInches(len)}</div>
          <Row label="Thickness"><Range min={0.08} max={0.45} step={0.01} value={w.thickness ?? (w.outside ? 0.32 : 0.12)} onChange={(v) => apply(updateWall(spec, levelId, w.id, { thickness: v }))} unit="m" /></Row>
          <Row label="Exterior">
            <select value={w.autoOutside ? 'auto' : w.outside ?? 'none'} onChange={(e) => {
              const value = e.target.value
              const next = updateWall(spec, levelId, w.id, { autoOutside: value === 'auto' || undefined,
                outside: value === 'left' || value === 'right' ? value : undefined })
              apply(value === 'auto' ? refreshWallRooms(next, levelId) : next)
            }}>
              {L.autoRooms && <option value="auto">Detect from rooms</option>}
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
            <button onClick={() => { const r = splitWall(spec, levelId, w.id, 0.5); apply(refreshWallRooms(r.spec, levelId)); if (r.corner) setSel({ kind: 'corner', id: r.corner }) }}>Split</button>
            <button className="danger" onClick={del}>Delete wall</button>
          </div>
        </div>
      )
    }
    if (sel.kind === 'dimension') {
      const index = Number(sel.id)
      const dim = L.dimensions?.[index]
      if (!dim) return null
      const len = distance(dim.a, dim.b)
      return <div className="ed-props ed-draft-inspector">
        <div className="ed-title">Dimension · {feetInches(len)} · {len.toFixed(2)} m</div>
        <Row label="Offset (m)"><DraftNumber name="Dimension offset" value={dim.offset} min={-30} max={30}
          onCommit={(offset) => apply(setDimension(spec, levelId, { ...dim, offset }, index))} /></Row>
        <div className="ed-buttons"><button className="danger" onClick={del}>Delete dimension</button></div>
      </div>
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
      const modelWidth = typeof f.p?.modelWidth === 'number' ? f.p.modelWidth : null
      const len = modelWidth ?? (typeof f.p?.len === 'number' ? f.p.len : null)
      return (
        <div className="ed-props">
          <div className="ed-piece-heading">
            <div className="ed-title">{f.imported?.name ?? catalogName(f.type)}</div>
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
                    <FinishSwatch color={option.color} texture={tex} />{option.label}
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
          {len !== null && <Row label="Length"><Range min={0.8} max={8} step={0.1} value={len} onChange={(v) => apply(updateFurniture(spec, f.id, { p: modelWidth === null ? { len: v } : { len: v, modelWidth: v } }))} unit="m" /></Row>}
          {f.type === 'bed' && (
            <Row label="Size"><select value={(f.p?.size as string) ?? 'queen'} onChange={(e) => apply(updateFurniture(spec, f.id, { p: modelWidth === null ? { size: e.target.value } : {
              size: e.target.value, modelWidth: e.target.value === 'king' ? 2.09 : e.target.value === 'twin' ? 1.16 : 1.76,
            } }))}><option>twin</option><option>queen</option><option>king</option></select></Row>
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

  const drafting = !showModel && tab === 'layout' && (tool === 'wall' || tool === 'measure')
  return (
    <PanelSurface id="editor-panel" className={`editor glass ${showModel ? 'editor-model' : ''} ${tab === 'furniture' ? 'editor-catalog' : ''} ${canvasExpanded ? 'editor-wide-canvas' : ''} ${drafting ? 'editor-drafting' : ''}`}
      label="Floor plan editor" side="left">
      <style>{draftingStyles}</style>
      <div ref={editorTop} className="ed-top">
        <div className="drawer-head">
          <span className="ed-heading"><IconEdit size={16} /> Floor plan</span>
          <div className="ed-switch" role="group" aria-label="Editor view">
            <button aria-pressed={!showModel} onClick={() => { if (showModel) { setGhost(null); setCanvasExpanded(false); onToggleView() } }}>2D plan</button>
            <button disabled={traceOnly} title={traceOnly ? 'Save the traced home to open its 3D view' : undefined} aria-pressed={showModel} onClick={() => { if (!showModel) { setGhost(null); onToggleView() } }}>3D view</button>
          </div>
          <div className="ed-head-actions">
            <button onClick={undo} disabled={!history.current.canUndo} aria-label="Undo">↶</button>
            <button onClick={redo} disabled={!history.current.canRedo} aria-label="Redo">↷</button>
            <button onClick={onClose} aria-label="Close editor" data-panel-focus><IconClose /></button>
          </div>
        </div>
        <div className="ed-workspace">
          <div className="ed-tabs">
            {TABS.map((t) => <button key={t} data-hotspots={t === 'hotspots' ? '' : undefined} className={tab === t ? 'on' : ''} aria-pressed={tab === t} onClick={() => {
              cancelProposal()
              if (t === 'furniture') select(null)
              setCanvasExpanded(false)
              setTab(t); changeTool('select'); setDrawingSettings(false); setPlacingHotspot(false)
              if (t === 'hotspots' && !showModel && !traceOnly) onToggleView()
            }}>{t}</button>)}
          </div>
          {!siteMode && <div className="ed-workspace-pickers">
            {spec.levels.length > 1 && (
              <select className="ed-level" aria-label="Plan level" value={levelId} onChange={(e) => chooseLevel(e.target.value)}>
                {floors.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            )}
            {(tab === 'layout' || tab === 'furniture') && !!L.rooms.length && tool === 'select' && <div className="ed-room-select">
              <select aria-label="Select room" value={selectedRoom?.id ?? ''} onChange={(e) => chooseRoom(e.target.value)}>
                <option value="">Room</option>
                {L.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
              </select>
            </div>}
          </div>}
        </div>
      </div>
      {newBuild && showCoach && tab === 'layout' && !showModel && <section className="ed-coach" aria-label="Start your new home">
        <strong>Start your new home</strong>
        <button aria-label="Dismiss new home guide" onClick={onDismissCoach}><IconClose size={16} /></button>
        <p>Choose Wall and close a loop to create a room.</p>
      </section>}
      {newBuild && tab === 'layout' && !showModel && <ArchPlanInput spec={spec} onLoad={loadArchPlan} />}
      {!showModel && (tab === 'layout' || siteMode) && <div className="ed-drawing-bar">
        <label className="ed-drawing-upload" title="Import PNG or JPG. Export PDF pages as images first.">
          {drawing ? 'Replace drawing' : 'Import drawing'}
          <input type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" aria-label={drawing ? 'Replace drawing' : 'Import drawing'} onChange={(e) => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (file) void importDrawing(file)
          }} />
        </label>
        {tab === 'layout' && spec.levels.some((L) => L.rooms.some((r) => r.floorVisible !== false)) &&
          <button className="ed-primary" disabled={furnishingRooms} onClick={() => void furnishAll()}>
            {furnishingRooms ? 'Furnishing rooms…' : 'Furnish rooms'}
          </button>}
        {drawing && <button aria-expanded={drawingSettings} onClick={() => setDrawingSettings((open) => !open)}>Drawing settings</button>}
        {traceDraft && tab === 'layout' && <button className={newBuild ? 'ed-save-draft' : undefined}
          onClick={() => { changeTool('select'); setTab('file') }}>{newBuild ? 'Save as new home' : 'Save new home'}</button>}
        {siteMode && <>
          <button aria-pressed={drawingAction === 'lot'} onClick={() => { setDrawingSettings(false); startDrawingAction('lot') }}>
            {spec.site.boundary ? 'Retrace lot' : 'Trace lot'}
          </button>
          <button aria-pressed={drawingAction === 'slope'} onClick={() => { setDrawingSettings(false); startDrawingAction('slope') }}>Set downhill</button>
        </>}
      </div>}
      {!showModel && tab === 'layout' && wholeFurnishMessage && <p className="ed-furnish-status" role="status">{wholeFurnishMessage}</p>}
      <PlanCanvas spec={spec} levelId={levelId} tool={tool} selection={sel} onSelect={select}
        target={planTarget} focusRoom={planFocus} catalogPreview={showModel ? null : ghost} roomPreview={proposal?.added ?? NO_FURNITURE}
        inspectFurniture={ctx.inspect} onPlaceFurniture={(p) => { if (activeEntry) place(activeEntry, { point: p }, true) }}
        onAimFurniture={(p) => { if (activeEntry) place(activeEntry, p ? { point: p } : null, false) }}
        onChange={apply} onPreview={preview} onTool={changeTool} onDelete={del} onRotate={rotate} bounds={bounds}
        showTools={tab === 'layout'} roof={tab === 'roof'} site={siteMode} highlightGrid={newBuild}
        onRoof={(a, b) => {
          const next = drawRoof(spec, levelId, a, b, roofToRedraw)
          if (!next) return false
          apply(next); changeTool('select')
          return true
        }}
        drawing={tab === 'layout' || siteMode ? drawing : undefined} drawingAction={drawingAction} drawingPoints={drawingPoints}
        onDrawingPoint={drawingPoint} onDrawingMove={(centre) => changeDrawing({ centre })}
        onDrawingCancel={() => changeTool('select')} fitVersion={fitVersion} />
      {showModel && present && <ModelFurnitureControls engine={engine} selected={selectedPiece} base={ctx.base}
        ghost={ghost} armed={!!activeEntry} onTap={modelTap} onLeave={() => setGhost(null)}
        expanded={canvasExpanded} onExpand={() => setCanvasExpanded((v) => !v)}
        onAim={(x, y) => { if (activeEntry) place(activeEntry, modelTarget(activeEntry, x, y), false) }}
        onFit={() => focusModel(engine, L, selectedRoom)}
        onRotate={(rot) => {
          if (selectedPiece) apply(updateFurniture(spec, selectedPiece.item.id, { rot, x: selectedPiece.item.x, z: selectedPiece.item.z }))
        }} />}
      {showModel && present && tab === 'hotspots' && hotspots.length > 0 && engine.canvas.parentElement &&
        createPortal(<HotspotMarkers engine={engine} hotspots={hotspots} selected={hotspotId} onSelect={setHotspotId}
          onMove={(id, x, y) => {
            if (document.elementsFromPoint(x, y).find((el) => !el.closest('.hotspot-layer')) !== engine.canvas) return
            const anchor = engine.placeHotspot(x, y, L)
            if (anchor) { changeHotspot(id, anchor); setHotspotId(id) }
          }} />, engine.canvas.parentElement)}
      <div className="ed-body" data-tracing-outline={newBuild && (drawingAction === 'room' || drawingAction === 'lot') ? '' : undefined}>
        {!showModel && drawingAction === 'calibrate' && drawing && <div className="ed-drawing-controls">
          <p className="ed-hint" role="status">{drawingPoints.length === 0 ? 'Tap the first end of a known distance.' :
            drawingPoints.length === 1 ? 'Tap the other end of that distance.' : 'Enter the real distance between the marks.'}</p>
          <div className="ed-drawing-actions">
            {drawingPoints.length === 2 && <div className="ed-drawing-measurement" onKeyDown={(e) => {
              if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); applyScale() }
            }}>
              <label><input ref={calibrationFeet} type="number" aria-label="Feet" min="0" step="1" placeholder="0" /> ft</label>
              <label><input ref={calibrationInches} type="number" aria-label="Inches" min="0" max="11.999" step="any" placeholder="0" /> in</label>
              <button onClick={applyScale}>Apply scale</button>
            </div>}
            <button onClick={() => startDrawingAction(null)}>Cancel</button>
          </div>
        </div>}
        {!showModel && (drawingAction === 'lot' || drawingAction === 'room' || drawingAction === 'slope') && <div className="ed-drawing-controls">
          <p className="ed-hint" role="status">{drawingAction === 'slope' ? (drawingPoints.length ? 'Tap a point farther downhill.' : 'Tap the uphill end of the slope.') :
            `Tap each corner of the ${drawingAction === 'lot' ? 'lot' : 'room'}. Then close the outline.`}</p>
          <div className="ed-drawing-actions">
            {drawingAction !== 'slope' && <>
              <button disabled={drawingPoints.length < 3} onClick={finishTrace}>Close outline</button>
              <button disabled={!drawingPoints.length} onClick={() => setDrawingPoints((points) => points.slice(0, -1))}>Undo point</button>
            </>}
            <button onClick={() => changeTool('select')}>Cancel</button>
          </div>
        </div>}
        {!showModel && (tab === 'layout' || siteMode) && drawing && drawingSettings && (!drawingAction || drawingAction === 'move') &&
          <div className="ed-drawing-controls">
            <div className="ed-drawing-title"><strong title={drawing.name}>{drawing.name}</strong><button onClick={() => {
              setDrawings((all) => ({ ...all, [drawingKey]: undefined })); setDrawingSettings(false); startDrawingAction(null)
            }}>Remove</button></div>
            <div className="ed-drawing-actions">
              <button onClick={() => startDrawingAction('calibrate')}>Calibrate scale</button>
              <button aria-pressed={drawingAction === 'move'} onClick={() => startDrawingAction(drawingAction === 'move' ? null : 'move')}>
                {drawingAction === 'move' ? 'Done moving' : 'Move drawing'}
              </button>
              {!siteMode && !traceDraft && <button onClick={beginBlank}>Start blank plan</button>}
            </div>
            {drawingAction === 'move' && <p className="ed-hint">Drag the drawing to align it with the plan.</p>}
            <div className="ed-drawing-actions">
              <label>Rotation <input type="number" aria-label="Drawing rotation" min="-360" max="360" step="any" value={drawing.rotation}
                onChange={(e) => changeDrawing({ rotation: Math.max(-360, Math.min(360, Number(e.target.value))) })} />°</label>
              <label>Opacity <input type="range" min={0} max={0.9} step={0.05} value={drawing.opacity}
                onChange={(e) => changeDrawing({ opacity: e.target.valueAsNumber })} /></label>
              <label><input type="checkbox" checked={drawing.snap} onChange={(e) => changeDrawing({ snap: e.target.checked })} /> Snap to ink</label>
            </div>
          </div>}
        {siteMode && !drawingAction && (!drawingSettings || !drawing || showModel) && <div className="ed-drawing-controls">
          <p className="ed-hint">{showModel ? 'Open the 2D plan to trace a lot or set its grade.' : 'Trace the property line, then mark the downhill direction on the plan.'}</p>
          {!showModel && <div className="ed-drawing-actions">
            <label>Grade <input key={spec.site.slope?.grade} type="number" aria-label="Site grade percent" min={0} max={60} step={1}
              defaultValue={Math.round((spec.site.slope?.grade ?? 0.08) * 100)} onBlur={(e) => {
                const value = e.currentTarget.valueAsNumber
                if (Number.isFinite(value) && value / 100 !== (spec.site.slope?.grade ?? 0.08)) setSlope({ grade: Math.max(0, Math.min(60, value)) / 100 })
              }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />%</label>
            {spec.site.slope && <span>{Math.round(spec.site.slope.toward) % 360}° downhill</span>}
            {spec.site.boundary && <button onClick={() => {
              const { boundary: _boundary, ...site } = spec.site
              apply({ ...spec, site })
            }}>Clear lot</button>}
          </div>}
        </div>}
        {tab === 'layout' && !drawingAction && (!drawingSettings || !drawing || showModel) && inspector}
        {tab === 'levels' && <div className="ed-props ed-draft-inspector" aria-label="Manage levels">
          <div className="ed-buttons">
            <button className="ed-primary" onClick={() => createLevel(false)}>Add level</button>
            <button onClick={() => createLevel(true)}>Duplicate level</button>
            <button aria-label="Move down" disabled={floorIndex === 0} onClick={() => reorderLevel(-1)}>↓</button>
            <button aria-label="Move up" disabled={floorIndex === floors.length - 1} onClick={() => reorderLevel(1)}>↑</button>
          </div>
          <Row label="Level name"><input aria-label="Level name" key={L.id + L.name} defaultValue={L.name} maxLength={64}
            onBlur={(e) => {
              const name = e.target.value.trim()
              if (name && name !== L.name) apply({ ...spec, levels: spec.levels.map((l) => l === L ? { ...l, name } : l) })
              else e.target.value = L.name
            }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></Row>
          <p className="ed-hint">{L.name} · elevation {L.elevation.toFixed(2)} m · clear height {L.ceiling.toFixed(2)} m</p>
        </div>}
        {tab === 'furniture' && (sel?.kind === 'furniture' ? inspector : <FurnitureCatalog
          library={engine.lib} armed={activeEntry ? catalogEntryKey(activeEntry) : null} onPoint={catalogPoint} onCancel={() => setGhost(null)}
          onArm={(entry) => { setArmed(entry); setGhost(null); setTool('furniture') }} />)}
        {tab === 'roof' && (
          <div className="ed-draft-inspector">
            <div className="ed-buttons">
              {!showModel && tool !== 'roof' && <button className="ed-primary" onClick={() => beginRoof()}>Draw roof</button>}
              {!showModel && tool === 'roof' && <button onClick={() => changeTool('select')}>Cancel roof drawing</button>}
            </div>
            {!showModel && tool === 'roof' && <p className="ed-hint" role="status">Tap opposite corners of the roof footprint.</p>}
            {spec.roofs.map((r) => (
              <div key={r.id} className="ed-props ed-roof">
                <div className="ed-title">{r.posts?.length ? 'Porch cover' : 'Roof'} · {r.kind} · {r.w.toFixed(2)} × {r.d.toFixed(2)} m</div>
                <Row label="Shape"><select aria-label="Roof shape" value={r.kind} onChange={(e) => {
                  const kind = e.target.value as 'shed' | 'gable' | 'flat'
                  apply(updateRoof(spec, r.id, { kind, dir: kind === 'gable' ? 'ns' : kind === 'shed' ? 's' : r.dir,
                    ridge: kind === 'flat' ? r.eave : Math.max(r.ridge, r.eave + 0.6) }))
                }}><option value="shed">Shed</option><option value="gable">Gable</option><option value="flat">Flat</option></select></Row>
                {r.kind !== 'flat' && (
                  <Row label="Slopes to"><select value={r.dir} onChange={(e) => apply(updateRoof(spec, r.id, { dir: e.target.value as typeof r.dir }))}>
                    {(r.kind === 'gable' ? ['ns', 'ew'] : ['n', 's', 'e', 'w']).map((d) => <option key={d} value={d}>{ROOF_DIR_LABEL[d]}</option>)}
                  </select></Row>
                )}
                <Row label="Eave (m)"><DraftNumber name="Roof eave height" value={r.eave} min={-50} max={100}
                  onCommit={(eave) => apply(updateRoof(spec, r.id, { eave, ridge: r.kind === 'flat' ? eave : Math.max(eave, r.ridge) }))} /></Row>
                {r.kind !== 'flat' && <Row label="Peak (m)"><DraftNumber name="Roof peak height" value={r.ridge} min={r.eave} max={100}
                  onCommit={(ridge) => apply(updateRoof(spec, r.id, { ridge }))} /></Row>}
                <Row label="Overhang (m)"><DraftNumber name="Roof overhang" min={0} max={1.5}
                  value={Math.max(...Object.values(r.overhang))} onCommit={(v) => {
                    const zero = Object.values(r.overhang).every((edge) => edge === 0)
                    const at = (edge: number) => edge > 0 || zero ? v : 0
                    apply(updateRoof(spec, r.id, { overhang: { n: at(r.overhang.n), s: at(r.overhang.s), e: at(r.overhang.e), w: at(r.overhang.w) } }))
                  }} /></Row>
                <Row label="Solar"><Range min={0} max={8} step={1} value={r.solar?.cols ?? 0} onChange={(v) => apply(updateRoof(spec, r.id, { solar: v > 0 ? { rows: r.solar?.rows ?? 2, cols: v, fromTop: r.solar?.fromTop ?? 0.5 } : undefined }))} /></Row>
                <div className="ed-buttons">
                  {!showModel && !r.posts?.length && <button disabled={tool === 'roof'} onClick={() => beginRoof(r.id)}>Redraw footprint</button>}
                  <button className="danger" onClick={() => { changeTool('select'); apply(deleteRoof(spec, r.id)) }}>Delete roof</button>
                </div>
              </div>
            ))}
          </div>
        )}
        {tab === 'hotspots' && <section className="hotspot-editor" aria-label="Edit hotspots">
          <div className="ed-buttons">
            <button type="button" className="ed-primary" aria-pressed={placingHotspot} disabled={traceOnly} onClick={() => {
              setPlacingHotspot(!placingHotspot)
              if (!showModel && !placingHotspot) onToggleView()
            }}>{placingHotspot ? 'Cancel placement' : 'Add hotspot'}</button>
            {selectedHotspot && <button type="button" className="danger" onClick={() => {
              changeHotspot(selectedHotspot.id)
              setHotspotId(undefined)
            }}>Delete hotspot</button>}
          </div>
          <p className="ed-hint">{placingHotspot ? 'Tap a surface in the 3D view.' : 'Drag a marker in the 3D view to move it.'}</p>
          {!!hotspots.length && <label>Hotspot<select value={selectedHotspot?.id ?? ''} onChange={(e) => setHotspotId(e.target.value)}>
            <option value="">Choose a hotspot</option>
            {hotspots.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select></label>}
          {selectedHotspot && <HotspotFields key={selectedHotspot.id} spot={selectedHotspot} views={spec.views}
            onApply={(patch) => changeHotspot(selectedHotspot.id, patch)} onToast={onToast} />}
        </section>}
        {tab === 'file' && (
          <div className="ed-file">
            <div className="ed-save-home">
              <input aria-label="New home name" placeholder={newBuild ? 'My new home' : traceOnly ? 'My traced home' : `${spec.name} copy`} value={homeName}
                maxLength={64} onChange={(e) => setHomeName(e.target.value)} onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); saveNew() }
                }} />
              <button className="primary" onClick={saveNew}>Save as new home</button>
            </div>
            {traceOnly && <button onClick={discardBlank}>Return to previous plan</button>}
            {!traceDraft && <button onClick={save}>Save on this device</button>}
            {!traceDraft && <button onClick={exportGlb}>Save 3D model (.glb in a .zip)</button>}
            <button onClick={exportArch}>Save text plan (.arch)</button>
            <label className="ed-import">Open text plan (.arch)<input type="file" accept=".arch,text/plain" onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (file) void importArch(file)
            }} /></label>
            {!newBuild && <ArchPlanInput spec={spec} onLoad={loadArchPlan} />}
            <button onClick={exportJson}>Save plan file (.json)</button>
            <ExportMenu home={traceDraft && homeName.trim() ? { ...spec, name: homeName.trim() } : spec}
              finishes={exportFinishes} options={{ ...exportOptions, measure: bounds }} engine={engine} onToast={onToast} />
            <label className="ed-import">Open a plan file…<input type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f) }} /></label>
            <button onClick={saveSweetHome}>Export Sweet Home 3D (.sh3d)</button>
            <label className="ed-import">
              {importingSweetHome ? 'Importing Sweet Home 3D…' : 'Import Sweet Home 3D…'}
              <input type="file" aria-label="Import Sweet Home 3D" accept=".sh3d,.sh3x" disabled={importingSweetHome} onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void openSweetHome(file)
              }} />
            </label>
            {!traceDraft && !isCustomHome(home.id) && <button className="danger" onClick={reset}>Reset to the Cuby original</button>}
            {newBuild ? <p className="ed-hint">Find saved builds under My homes on this device.</p>
              : traceDraft ? <p className="ed-hint">Save the traced geometry to open it in 3D. Reference images stay in this editor session.</p>
              : <p className="ed-hint">Edits rebuild the 3D model live. The .glb opens in Blender, SketchUp, Rhino or any glTF viewer; the plan file re-opens here.</p>}
          </div>
        )}
      </div>
    </PanelSurface>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <label className="ed-row"><span>{label}</span>{children}</label>
}

function DraftNumber({ name, value, min, max, onCommit }: { name: string; value: number; min: number; max: number; onCommit: (value: number) => void }) {
  const initial = String(Number(value.toFixed(3)))
  return <input key={value} type="number" aria-label={name} defaultValue={initial} min={min} max={max} step="any"
    onBlur={(e) => {
      const field = e.currentTarget
      if (field.value !== initial && field.validity.valid && Number.isFinite(field.valueAsNumber)) onCommit(field.valueAsNumber)
      else field.value = initial
    }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}

function Range({ value, min, max, step, onChange, unit }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; unit?: string }) {
  return (
    <span className="ed-range">
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <em>{step >= 1 ? value : value.toFixed(2)}{unit ? ` ${unit}` : ''}</em>
    </span>
  )
}

function HotspotFields({ spot, views, onApply, onToast }: {
  spot: HotspotSpec
  views: HomeSpec['views']
  onApply: (patch: Partial<HotspotSpec>) => void
  onToast: (message: string) => void
}) {
  const [draft, setDraft] = useState(spot)
  useEffect(() => { setDraft(spot) }, [spot])
  const apply = () => {
    if (draft.image && !hotspotImage(draft.image)) { onToast('Use a local assets path or add a photo.'); return }
    if (draft.kind === 'link' && !hotspotLink(draft.link)) { onToast('Enter an HTTP or HTTPS link.'); return }
    if (draft.kind === 'view' && !views.some(({ id }) => id === draft.view)) { onToast('Choose a camera view.'); return }
    const { kind, title, body, image, link, view } = draft
    onApply({ kind, title: title.trim() || 'Untitled hotspot', body, image: image || undefined, link: link || undefined, view: view || undefined })
  }
  return <div className="hotspot-fields">
    <label>Title<input maxLength={120} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
    <label>Text<textarea rows={3} maxLength={3000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label>
    <label>Type<select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as HotspotSpec['kind'] })}>
      {HOTSPOT_KINDS.map((kind) => <option key={kind} value={kind}>{kind[0].toUpperCase() + kind.slice(1)}</option>)}
    </select></label>
    {draft.kind === 'link' && <label>Link<input type="url" value={draft.link ?? ''} onChange={(e) => setDraft({ ...draft, link: e.target.value })} /></label>}
    {draft.kind === 'view' && <label>Camera view<select value={draft.view ?? ''} onChange={(e) => setDraft({ ...draft, view: e.target.value })}>
      <option value="">Choose a view</option>
      {views.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>}
    {draft.image?.startsWith('data:') ? <button type="button" onClick={() => setDraft({ ...draft, image: undefined })}>Remove attached photo</button>
      : <label>Image path<input placeholder="assets/photo.webp" value={draft.image ?? ''} onChange={(e) => setDraft({ ...draft, image: e.target.value })} /></label>}
    <label>Add photo<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" onChange={(e) => {
      const file = e.target.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = () => {
        const image = String(reader.result)
        if (hotspotImage(image)) setDraft((current) => ({ ...current, image }))
        else onToast('Choose a PNG, JPEG, WebP, GIF or AVIF image.')
      }
      reader.onerror = () => onToast('The photo could not be read.')
      reader.readAsDataURL(file)
    }} /></label>
    <button type="button" className="ed-primary" onClick={apply}>Apply hotspot</button>
  </div>
}
