import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { Engine } from '../engine/Engine'
import { classifyGpu, readQualityMode, saveQualityMode, type QualityMode } from '../engine/quality'
import type { RoomInfo } from '../builder/buildHome'
import { PerformancePanel } from './PerformancePanel'
import type { NavSnapshot, NavMode } from '../nav/Navigator'
import { isProjectionMode, PROJECTION_MODES } from '../nav/projections'
import type { TourStatus } from '../nav/TourPlayer'
import type { Upgrades } from '../model/configuration'
import type { Finishes, FloorZone, HomeSpec, LevelSpec, ViewSpec } from '../model/spec'
import { emptyWallPaint, paintRoom, paintWall, resolveWallFinish, wallFinish, WALL_FINISHES } from '../model/wallFinish'
import type { WallPaint } from '../model/wallFinish'
import { HOMES, homeById } from '../model/homes'
import { CUSTOM_HOME_PREFIX, getCustomHomes, isCustomHome, setOverride } from '../model/homes/overrides'
import { canonicalInterior, hasInteriorPackages, packageSpec } from '../furniture/interiorPackages'
import { interiorPalette } from '../engine/materials'
import { History } from '../editor/ops'
import { diffFurniture, switchFurnitureStyle, withFurnitureEdits } from '../editor/furnitureEdits'
import type { WallView } from '../engine/cutaway'
import { floorZone } from '../builder/rooms'
import { diffFloorFinishes, withFloorFinishes } from '../model/surfaceFinish'
import type { SurfaceCategory, SurfaceTarget } from '../model/surfaceFinish'
import { HomeOptionsPanel } from './HomeOptionsPanel'
import { EMPTY_OPTIONS } from '../model/options'
import type { HomeOptions } from '../model/options'
import { SurfaceMaterials } from './SurfaceMaterials'
import { EMPTY_EXTERIOR } from '../model/exterior'
import type { ExteriorDesign } from '../model/exterior'
import { decodeQueryState, decodeState, encodeState, type AppState, type Panel } from './state'
import { hourForHome } from '../engine/sky'
import { DEFAULT_SKY, type SkyMode } from '../engine/weather'
import type { Look } from '../engine/looks'
import {
  CubyMark, IconBrochure, IconCamera, IconClose, IconDesign, IconEdit, IconExterior, IconHomes, IconInfo, IconMaterials, IconMoon, IconMore, IconNext, IconOptions, IconOrbit, IconPause,
  IconPlan, IconPlay, IconPrev, IconShare, IconSkip, IconSun, IconWalk,
} from './icons'
import { Joystick } from './Joystick'
import { artifactConfiguration, artifactPage, ShareLinks, websiteLink } from './ShareLinks'
import { Collection, SkyControl, TimeControl } from './parts'
import { DesignDrawer } from './DesignDrawer'
import { ViewerHotspots } from './Hotspots'

// Owner request (v53): no floating "i" dots or info cards, and no Views box above the dock. Interim switches until the chrome redesign replaces them.
const SHOW_HOTSPOTS = false
const SHOW_VIEWS_BOX = false
import { ExportMenu } from './ExportMenu'
import { SunPanel } from './SunPanel'
import { DEFAULT_STUDY } from '../sun/study'
import type { StudySettings } from '../sun/study'
import { GestureHints, useGestureHints } from './GestureHints'
import { Landing, hasLandingRenders } from './Landing'
import { LandingWork } from './landingWork'
import { LoadingScene } from './LoadingScene'
import { postStudioMessage, readSiteMessage, readStudioParams } from './embedProtocol'
import type { OpeningProgress } from '../engine/sceneWork'
import { fade, focusAfterRender, handoffMs, PanelSurface, Selection, spring } from './motion'
import { hasPhotoTour, viewFromPose } from './presentationData'
import type { PhotoPose } from './presentationData'
import modelCredits from '../furniture/modelCredits.json'
import './styles.css'
import './explore.css'

const isTouch = matchMedia('(pointer: coarse)').matches
const hideUi = new URLSearchParams(location.search).get('ui') === '0'
const entry = readStudioParams(location.search)
const artifact = artifactPage()
const draftHome: HomeSpec = {
  ...HOMES[0],
  id: CUSTOM_HOME_PREFIX + 'draft',
  name: 'New home',
  site: { ...HOMES[0].site, sky: 'day' },
  openingLight: undefined,
}
const featuredHomes = HOMES.filter(({ id }) => hasLandingRenders(id))
const modes = [['orbit', 'Exterior', IconExterior], ['walk', 'Walk in', IconWalk], ['plan', 'Plan', IconPlan]] as const
const projectionNames = { top: 'Top', front: 'Front', side: 'Side', ortho: 'Ortho' } as const
const projectionKeys = { KeyT: 'top', KeyF: 'front', KeyS: 'side', KeyI: 'ortho' } as const
const perspectiveKeys = { KeyO: 'orbit', KeyW: 'walk', KeyP: 'plan' } as const
const wallViews = [['up', 'Walls up'], ['cutaway', 'Cutaway'], ['down', 'Walls down']] as const
const feet = (value: string) => value.replace(/'(?=\d)/g, '′ ').replace(/'/g, '′').replace(/"/g, '″')

function updateViewEdges(strip: HTMLDivElement) {
  strip.toggleAttribute('data-scroll-start', strip.scrollLeft > 1)
  strip.toggleAttribute('data-scroll-end', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1)
}

interface HomeTool {
  label: string
  Icon: typeof IconInfo
  panel?: NonNullable<Panel>
  className?: string
  disabled?: boolean
  busy?: boolean
  run: (trigger: HTMLElement) => void
}

// the heavy panels stream in on demand so their code (PlanCanvas, fflate) stays out of the first bundle
const loadEditor = () => import('../editor/EditorPanel')
const EditorPanel = lazy(() => loadEditor().then((m) => ({ default: m.EditorPanel })))
const BuildBuy = lazy(() => import('./BuildBuy').then((m) => ({ default: m.BuildBuy })))
const PhotoPanel = lazy(() => import('./PhotoPanel').then((m) => ({ default: m.PhotoPanel })))
const Presentation = lazy(() => import('./Presentation').then((m) => ({ default: m.Presentation })))

function showPhotoPose(engine: Engine, view: ViewSpec, pose: PhotoPose) {
  const authored = engine.spec?.views.find(({ id, mode }) => id === view.id && mode === 'walk') ?? view
  engine.nav.jumpTo(authored, { immediate: true, fit: false })
  const { x, y, z } = engine.camera.position
  // Use the same cleared walk spawn as the baker, while keeping the tour's current look direction.
  engine.nav.jumpTo(viewFromPose(authored, pose, [x, y, z]), { immediate: true, fit: false })
}

function startingState(home: HomeSpec, viewId: string | null = null): AppState {
  return { homeId: home.id, finishes: { ...home.finishes }, upgrades: {}, wallPaint: emptyWallPaint(), hour: hourForHome(home), look: 'Natural', sky: DEFAULT_SKY, viewId }
}

function artifactState(hash: string, homes: HomeSpec[]): AppState | null {
  if (!artifact) return null
  let route = hash.replace(/^#/, '')
  if (!route && !entry.home && !entry.view) {
    try { route = localStorage.getItem('cuby.artifact.last-home') ?? '' } catch { /* Local storage can be unavailable. */ }
  }
  const viewOnly = route.startsWith('view-')
  const home = homes.find(({ id }) => id === (viewOnly ? route.slice(5) : route))
  if (!home) return null
  let saved: AppState | null = null
  try { saved = decodeState(localStorage.getItem(artifactConfiguration(home.id)) ?? '', [home]) } catch { /* Local storage can be unavailable. */ }
  return { ...(saved ?? startingState(home)), ...(viewOnly && { viewOnly: true }) }
}

function initialState(): AppState {
  if (entry.startNew) return startingState(draftHome)
  const homes = [...HOMES, ...getCustomHomes()]
  return artifactState(location.hash, homes) ?? decodeState(location.hash, homes)
    ?? decodeQueryState(location.search, homes)
    ?? startingState(homeById(entry.home ?? HOMES[0].id), entry.view)
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const brandRef = useRef<HTMLButtonElement>(null)
  const viewStrip = useRef<HTMLDivElement>(null)
  const moreButton = useRef<HTMLButtonElement>(null)
  const desktopInfo = useRef<HTMLButtonElement>(null)
  const infoClose = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const presentationReturn = useRef<Panel>(null)
  const pendingPhoto = useRef<{ homeId: string; view: ViewSpec; pose: PhotoPose } | null>(null)
  const reduced = useReducedMotion()
  const [state, setState] = useState<AppState>(initialState)
  const [queryEntry] = useState(() => decodeQueryState(location.search, [...HOMES, ...getCustomHomes()]) !== null)
  const [routeRevision, setRouteRevision] = useState(0)
  const [embedHidden, setEmbedHidden] = useState(entry.preload)
  const hostHidden = useRef(entry.preload)
  const embedProgress = useRef(-1)
  const draftHistory = useRef<History | null>(null)
  const [newBuildCoach, setNewBuildCoach] = useState(entry.startNew)
  const editHistory = useRef<History | null>(null)
  const [designSpec, setDesignSpec] = useState<HomeSpec | null>(null)
  const [wallView, setWallView] = useState<WallView>('up')
  const [buy, setBuy] = useState(false)
  const [stylePrompt, setStylePrompt] = useState<{ finishes: Finishes; upgrades: Upgrades } | null>(null)
  const [loadingStyle, setLoadingStyle] = useState<string | null>(null)
  const wallPaint = useRef(state.wallPaint)
  const wallUndo = useRef<WallPaint[]>([])
  const [painting, setPainting] = useState(false)
  const [wallSwatch, setWallSwatch] = useState(1)
  const [eyedropper, setEyedropper] = useState(false)
  const exteriorHistory = useRef<{ past: ExteriorDesign[]; future: ExteriorDesign[] }>({ past: [], future: [] })
  const [panel, setPanel] = useState<Panel>(entry.startNew ? 'edit' : null)
  const [landingHomeId, setLandingHomeId] = useState(() =>
    !entry.embed && !entry.startNew && !hideUi && !queryEntry && !location.hash && !entry.view && hasLandingRenders(state.homeId)
      ? state.homeId : null,
  )
  const [landingEntering, setLandingEntering] = useState(false)
  const [landingSelection, setLandingSelection] = useState(landingHomeId)
  const [showLandingProgress, setShowLandingProgress] = useState(false)
  const [landingWork] = useState(() => new LandingWork(landingHomeId === null))
  const [sceneStarted, setSceneStarted] = useState(0)
  const [graphics, setGraphics] = useState(readQualityMode)
  const [performanceOpen, setPerformanceOpen] = useState(() => new URLSearchParams(location.search).get('perf') === '1')
  const graphicsNotice = useRef(false)
  const restoreGraphicsPose = useRef<{ pose: NavSnapshot; homeId: string; level: string | null; wall: WallView } | null>(null)
  const releaseStreaming = useRef<(() => void) | null>(null)
  const [editorModel, setEditorModel] = useState(false)
  const [mode, setMode] = useState<NavMode>('orbit')
  const [plan, setPlan] = useState<{ levels: LevelSpec[]; levelId: string }>({ levels: [], levelId: '' })
  const [requestedMode, setRequestedMode] = useState<NavMode | null>(null)
  const [handoffHome, setHandoffHome] = useState<string | null>(null)
  const [room, setRoom] = useState<string | null>(null)
  const [progress, setProgress] = useState({ p: 0, label: 'Preparing scene' })
  const [toast, setToast] = useState<string | null>(null)
  const [timeOpen, setTimeOpen] = useState(false)
  const [sunOpen, setSunOpen] = useState(false)
  const [studyByHome, setStudyByHome] = useState<Record<string, StudySettings>>({})
  const [brochureStage, setBrochureStage] = useState('')
  const brochureBusy = !!brochureStage
  const [hasSaved, setHasSaved] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [orbitRooms, setOrbitRooms] = useState(false)
  const [tour, setTour] = useState<TourStatus | null>(null)
  const tourPause = useRef<HTMLButtonElement>(null)
  const tourLaunch = useRef<HTMLButtonElement>(null)
  const touring = tour !== null
  const [customHomes, setCustomHomes] = useState(getCustomHomes)
  const homes = [...HOMES, ...customHomes]
  const newBuild = state.homeId === draftHome.id
  const home = newBuild ? draftHome : homeById(state.homeId)
  const index = homes.findIndex((h) => h.id === home.id)
  const ready = progress.p >= 1
  const skyEnabled = ready && !!engineRef.current?.post.weather
  const collectionOpen = !hideUi && panel === 'homes'
  const presentationOpen = !hideUi && (panel === 'gallery' || panel === 'photo-tour')
  const landingOpen = landingHomeId !== null
  const sceneCovered = landingOpen || collectionOpen || presentationOpen
  const showingPoster = !sceneCovered && (!ready || handoffHome === home.id)
  const viewerCovered = sceneCovered || showingPoster
  const pauseRender = (entry.embed && !ready) || landingOpen || landingEntering || (ready && (collectionOpen || presentationOpen))
  const paintActive = painting && !hideUi && !viewerCovered && !panel && !timeOpen && !touring && mode !== 'plan'
  const { hint, markUsed } = useGestureHints(mode, isTouch, !hideUi && !viewerCovered && !panel && !timeOpen && !touring && !paintActive)
  const selectedMode = requestedMode ?? mode
  const projection = state.projection
  const viewMode = selectedMode === 'walk' ? 'walk' : 'orbit'
  const buildAvailable = ready && !state.viewOnly && !projection && mode === 'orbit' && !panel && !timeOpen && !touring && !paintActive && !brochureBusy
  const toolsOpen = panel === 'tools'
  const shareOpen = panel === 'share'
  const modalToolsOpen = toolsOpen || shareOpen
  const canvasCovered = useRef(false)
  const golden = hourForHome(home, 'golden')
  const storageKey = `cuby.configuration.${home.id}`
  const shareCode = encodeState(state)
  const shareLink = artifact ? new URL(artifact) : queryEntry ? websiteLink(state, location.href) : new URL(location.href)
  if (artifact) {
    shareLink.hash = state.homeId
    shareLink.search = ''
  } else if (!queryEntry) shareLink.hash = shareCode

  useEffect(() => {
    try { setHasSaved(!!localStorage.getItem(storageKey)) }
    catch { setHasSaved(false) }
  }, [storageKey])

  useLayoutEffect(() => {
    const strip = viewStrip.current
    if (!strip) return
    const resize = new ResizeObserver(() => updateViewEdges(strip))
    resize.observe(strip)
    return () => resize.disconnect()
  }, [])

  useLayoutEffect(() => {
    const strip = viewStrip.current
    if (!strip || !strip.clientWidth) return
    updateViewEdges(strip)
    strip.querySelector('.chip[aria-pressed="true"]')?.scrollIntoView({
      inline: 'center', block: 'nearest', behavior: reduced ? 'auto' : 'smooth',
    })
  }, [home.id, selectedMode, state.viewId, viewerCovered, reduced])

  useLayoutEffect(() => {
    canvasCovered.current = pauseRender
    const engine = engineRef.current
    if (engine) engine.renderPaused = hostHidden.current || pauseRender || engine.canvas.clientWidth === 0
  }, [pauseRender])

  useLayoutEffect(() => {
    const spec = engineRef.current?.spec
    if (entry.embed && ready && spec) postStudioMessage({ type: 'ready', home: spec.id })
  }, [ready])

  const reportEmbed: OpeningProgress = (phase, pct) => {
    if (!entry.embed || pct <= embedProgress.current) return
    embedProgress.current = pct
    postStudioMessage({ type: 'progress', phase, pct })
  }

  // ---- engine lifecycle
  useEffect(() => {
    const lifetime = new AbortController()
    const start = async () => {
      const scheduled = landingWork.background
      if (scheduled && !await landingWork.next(lifetime.signal)) return
      if (!canvasRef.current) return
      let engine: Engine
      try {
        engine = new Engine(canvasRef.current, {
          qualityMode: graphics,
          embed: entry.embed,
          resume: scheduled ? () => landingWork.next(lifetime.signal) : undefined,
        })
      } catch (error) {
        console.error('Graphics initialization failed', error)
        setProgress({ p: 0, label: 'WebGL 2 could not start' })
        if (entry.embed) postStudioMessage({ type: 'error', message: 'WebGL 2 could not start' })
        return
      }
      engine.events.onQualityReduced = () => showGraphicsNotice(engine, true)
      engine.renderPaused = hostHidden.current || canvasCovered.current || engine.canvas.clientWidth === 0
      engine.events.onPlanChange = (levels, levelId) => setPlan({ levels, levelId })
      engine.events.onModeChange = (m) => { setMode(m); setRequestedMode(null) }
      engine.events.onProjectionChange = (m) => setState((s) => (s.projection ?? null) === m ? s : { ...s, projection: m ?? undefined })
      engine.nav.onGesture = markUsed
      engine.events.onRoomChange = (r) => setRoom(r)
      engine.events.onViewChange = (viewId) => setState((s) => s.viewId === viewId ? s : { ...s, viewId })
      engine.events.onHour = (hour) => setState((s) => Math.abs(s.hour - hour) < 0.01 ? s : { ...s, hour })
      engine.events.onTourChange = (status, view) => {
        setTour(status)
        if (view) setState((s) => ({ ...s, viewId: view.id }))
      }
      engine.events.onContextLost = (lost) => { setToast(lost ? 'Graphics paused by the device — restoring…' : null) }
      const resize = new ResizeObserver(() => {
        engine.renderPaused = hostHidden.current || canvasCovered.current || engine.canvas.clientWidth === 0
        if (!engine.renderPaused || (entry.embed && engine.canvas.clientWidth > 0)) engine.resize()
      })
      resize.observe(engine.canvas)
      engineRef.current = engine
      ;(window as unknown as { engine: Engine }).engine = engine
      lifetime.signal.addEventListener('abort', () => {
        resize.disconnect()
        engine.dispose()
        engineRef.current = null
      }, { once: true })
      setSceneStarted((generation) => generation + 1)
    }
    void start()
    return () => lifetime.abort()
  }, [graphics, landingWork, markUsed]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { engineRef.current?.setLook(state.look) }, [sceneStarted, state.look])
  useEffect(() => { engineRef.current?.setSkyMode(state.sky) }, [sceneStarted, state.sky])

  // Hold the poster until the updated lighting and camera have reached the canvas.
  useEffect(() => {
    const engine = engineRef.current
    if (!sceneStarted || !engine) return
    const load = new AbortController()
    const current = () => !load.signal.aborted && engineRef.current === engine
    let frame = 0
    const opening = landingOpen ? {
      signal: load.signal,
      resume: () => landingWork.next(load.signal),
      preloading: () => landingWork.background,
      revealed: new Promise<void>((resolve) => { releaseStreaming.current = resolve }),
    } : entry.embed ? {
      signal: load.signal,
      resume: () => new Promise<number>((resolve) => {
        const done = (budget: number) => resolve(current() ? budget : 0)
        if (typeof requestIdleCallback === 'function') {
          requestIdleCallback((deadline) => done(deadline.didTimeout ? 2 : Math.max(1, Math.min(5, deadline.timeRemaining()))), { timeout: 80 })
        } else setTimeout(() => done(5), 0)
      }),
      report: reportEmbed,
      requireFurniture: !!state.furniture?.length,
      revealed: new Promise<void>((resolve) => { releaseStreaming.current = resolve }),
    } : undefined
    const afterPaint = (callback: () => void) => {
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(callback) })
    }
    const finish = () => {
      if (!current()) return
      if (pendingPhoto.current?.homeId === engine.spec?.id && pendingPhoto.current?.homeId === state.homeId) {
        const { view, pose } = pendingPhoto.current
        showPhotoPose(engine, view, pose)
        pendingPhoto.current = null
      }
      const saved = restoreGraphicsPose.current
      if (saved && saved.homeId === engine.spec?.id) {
        engine.nav.restore(saved.pose)
        if (saved.level) engine.setPlanLevel(saved.level)
        engine.setWallView(saved.wall)
        restoreGraphicsPose.current = null
      }
      setMode(engine.nav.mode)
      setRequestedMode(null)
      if (!landingOpen) document.body.dataset.ready = '1'
      if (entry.embed && !hostHidden.current) releaseStreaming.current?.()
      setProgress({ p: 1, label: 'Ready' })
    }

    const loadScene = async () => {
      try {
        engine.events.onProgress = (p, label) => {
          if (current() && p < 1) setProgress({ p, label })
        }
        reportEmbed('data', 3)
        const spec = newBuild ? draftHistory.current?.current ?? (await loadEditor()).newBuildPlan(draftHome) : homeById(state.homeId)
        if (!current()) return
        if (newBuild) reportEmbed('data', 5)
        await engine.loadHome(withFloorFinishes(spec, state.floors), state.finishes, state.viewId ?? undefined, state.upgrades,
          null, state.exterior, wallPaint.current, opening, state.variants)
        if (!current()) return
        if (engine.baseSpec) {
          const next = withFurnitureEdits(engine.baseSpec, state.furniture)
          editHistory.current = (newBuild ? draftHistory.current ??= new History(next) : new History(next))
          setDesignSpec(next)
          if (next !== engine.baseSpec) await engine.setFurniture(next)
        }
        if (!current()) return
        engine.setHour(state.hour)
        const q = new URLSearchParams(location.search)
        const cam = q.get('cam')
        if (cam) {
          const v = cam.split(',').map(Number)
          engine.nav.jumpTo({ id: 'dbg', name: 'dbg', mode: (q.get('mode') as 'orbit' | 'walk') ?? 'orbit', pos: [v[0], v[1], v[2]], target: [v[3], v[4], v[5]], fov: v[6] || 50 })
        }
        if (state.projection) engine.setProjection(state.projection)
        if (entry.embed) {
          setProgress({ p: 0.93, label: 'Preparing the first view' })
          await engine.prepareEmbeddedFrame(load.signal, reportEmbed)
          finish()
        } else if (opening) {
          setProgress({ p: 0.97, label: 'Preparing the first view' })
          if (!await opening.resume()) return
          engine.drawOpeningFrame()
          finish()
        } else if (engine.quality.desktop) {
          engine.drawOpeningFrame()
          finish()
        } else afterPaint(finish)
      } catch (e) {
        if (!current()) return
        console.error('loading failed', e)
        if (entry.embed) {
          postStudioMessage({ type: 'error', message: 'The studio could not prepare the scene' })
          setProgress({ p: 0, label: 'The studio could not prepare the scene' })
          return
        }
        setToast('Part of this scene could not load')
        setTimeout(() => setToast(null), 4000)
        finish()
      }
    }
    if (entry.embed) void loadScene()
    else afterPaint(() => { void loadScene() })
    return () => {
      load.abort()
      cancelAnimationFrame(frame)
      if (opening) {
        releaseStreaming.current?.()
        releaseStreaming.current = null
      }
    }
  }, [sceneStarted, state.homeId, routeRevision]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (landingOpen || newBuild || !ready) return
    if (artifact) {
      if (!state.viewOnly) {
        try {
          localStorage.setItem(artifactConfiguration(state.homeId), shareCode)
          localStorage.setItem('cuby.artifact.last-home', state.homeId)
        } catch { /* Continue with this session. */ }
      }
      if (!entry.embed) history.replaceState(null, '', '#' + (state.viewOnly ? 'view-' : '') + state.homeId)
    } else if (queryEntry) {
      const url = websiteLink(state, location.href, entry.embed)
      if (url.href !== location.href) history.replaceState(null, '', url)
    } else if (location.hash !== '#' + shareCode) {
      history.replaceState(null, '', location.pathname + location.search + '#' + shareCode)
    }
  }, [landingOpen, newBuild, ready, shareCode, state])

  const flash = useCallback((msg: string, duration = 2200) => {
    setToast(msg)
    setTimeout(() => setToast((current) => current === msg ? null : current), duration)
  }, [])

  function showGraphicsNotice(engine: Engine, adjusted = false) {
    if (hideUi || graphicsNotice.current || !engine.quality.desktop) return
    const message = engine.gpu.software || classifyGpu(engine.gpu.renderer) === 'software'
      ? 'Your browser is using software graphics. Turn on hardware acceleration in Edge settings (edge://settings/system) and, on laptops with two GPUs, set Edge to the high-performance GPU in Windows Graphics settings.'
      : graphics === 'auto' && (adjusted || engine.quality.tier !== 'high')
        ? 'Auto selected lighter graphics for this GPU.'
        : null
    if (!message) return
    graphicsNotice.current = true
    flash(message, message.startsWith('Your browser') ? 9000 : 3500)
  }

  useEffect(() => {
    if (ready && !landingOpen && engineRef.current) showGraphicsNotice(engineRef.current)
  }, [ready, landingOpen, sceneStarted]) // eslint-disable-line react-hooks/exhaustive-deps

  function changeGraphics(next: QualityMode) {
    if (next === graphics || !ready) return
    const engine = engineRef.current
    if (engine?.spec) restoreGraphicsPose.current = {
      pose: engine.nav.snapshot(), homeId: engine.spec.id, level: engine.activePlanLevel, wall: engine.wallView,
    }
    const url = new URL(location.href)
    url.searchParams.delete('q')
    url.searchParams.delete('quality')
    if (!entry.embed) history.replaceState(null, '', url)
    saveQualityMode(next)
    document.body.dataset.ready = '0'
    setProgress({ p: 0, label: 'Applying graphics quality' })
    setGraphics(next)
  }

  const updateWallPaint = useCallback((next: WallPaint, record = true) => {
    if (next === wallPaint.current) return
    if (record) wallUndo.current = [...wallUndo.current.slice(-39), wallPaint.current]
    wallPaint.current = next
    engineRef.current?.setWallPaint(next)
    setState((current) => ({ ...current, wallPaint: next }))
  }, [])

  const undoWallPaint = () => {
    const previous = wallUndo.current.pop()
    if (previous) updateWallPaint(previous, false)
  }

  useEffect(() => {
    const engine = engineRef.current
    if (!engine || !paintActive) return
    engine.nav.onWallPress = (x, y, held) => {
      const face = engine.getWallAt(x, y)
      if (!face) return false
      const current = wallPaint.current
      if (eyedropper) {
        const sample = resolveWallFinish(current, face)
        setWallSwatch(sample)
        setEyedropper(false)
        flash(`Sampled ${wallFinish(sample).label}`)
      } else if (held && face.room) {
        updateWallPaint(paintRoom(current, face.room, wallSwatch, engine.home?.wallFaces.values()))
        flash(`Room painted · ${wallFinish(wallSwatch).label}`)
      } else {
        updateWallPaint(paintWall(current, face, wallSwatch))
        flash(`Wall painted · ${wallFinish(wallSwatch).label}`)
      }
      return true
    }
    return () => { engine.nav.onWallPress = null }
  }, [paintActive, eyedropper, wallSwatch, updateWallPaint, flash])

  const closePanel = useCallback(() => {
    if (collectionOpen && !opener.current) opener.current = brandRef.current
    setPanel(null)
    setTimeOpen(false)
    setSunOpen(false)
  }, [collectionOpen])

  // During tracing, a focused render control can disappear as the panel updates.
  useEffect(() => {
    if (panel !== 'photo') return
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closePanel()
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [panel, closePanel])

  const togglePanel = (next: Panel, trigger: HTMLElement) => {
    if (panel === next) { closePanel(); return }
    opener.current = trigger
    if (next === 'edit' || next === 'photo') engineRef.current?.setProjection(null)
    setBuy(false)
    setTimeOpen(false)
    setPanel(next)
  }

  const openPresentation = (next: 'gallery' | 'photo-tour', trigger: HTMLElement) => {
    presentationReturn.current = collectionOpen ? panel : null
    if (!collectionOpen) opener.current = trigger
    setTimeOpen(false)
    setBuy(false)
    setPanel(next)
  }

  const closePresentation = () => {
    const previous = presentationReturn.current
    presentationReturn.current = null
    if (previous) setPanel(previous)
    else closePanel()
  }

  const toggleTime = (trigger: HTMLElement) => {
    if (timeOpen) { closePanel(); return }
    opener.current = trigger
    setBuy(false)
    setPanel(null)
    setSunOpen(false)
    setTimeOpen(true)
  }

  useLayoutEffect(() => {
    if (panel || timeOpen || viewerCovered || touring) return
    const trigger = opener.current === moreButton.current && !moreButton.current?.offsetWidth
      ? desktopInfo.current : opener.current
    focusAfterRender(trigger)
    opener.current = null
  }, [panel, timeOpen, viewerCovered, touring])

  useLayoutEffect(() => {
    if (panel === 'info' && opener.current === moreButton.current) focusAfterRender(infoClose.current)
  }, [panel])

  useEffect(() => {
    if (!handoffHome) return
    const timer = setTimeout(() => setHandoffHome(null), handoffMs)
    return () => clearTimeout(timer)
  }, [handoffHome])

  const loadRoute = useCallback((next: AppState) => {
    if (pendingPhoto.current?.homeId !== next.homeId) pendingPhoto.current = null
    engineRef.current?.cancelQueuedHour()
    document.body.dataset.ready = '0'
    setRequestedMode(null)
    setProgress({ p: 0, label: 'Preparing scene' })
    setPainting(false)
    setEyedropper(false)
    setPresenting(false)
    setOrbitRooms(false)
    setWallView('up')
    setBuy(false)
    setStylePrompt(null)
    editHistory.current = null
    setDesignSpec(null)
    wallUndo.current = []
    wallPaint.current = next.wallPaint
    exteriorHistory.current = { past: [], future: [] }
    const engine = engineRef.current
    if (engine?.spec?.id === next.homeId && engine.wallView !== 'up') engine.setWallView('up')
    setState(next)
    setRouteRevision((revision) => revision + 1)
    closePanel()
  }, [closePanel])

  const goHome = useCallback((id: string, fromCollection = false, viewId: string | null = null) => {
    const h = homeById(id)
    if (fromCollection && !reduced) setHandoffHome(h.id)
    if (h.id === home.id) { closePanel(); return }
    const next: AppState = {
      homeId: h.id, finishes: { ...h.finishes }, upgrades: {}, wallPaint: emptyWallPaint(),
      hour: hourForHome(h), viewId, look: state.look, sky: state.sky, viewOnly: state.viewOnly,
    }
    if (!landingOpen && !entry.embed) {
      let search = location.search
      if (home.id === draftHome.id) {
        const params = new URLSearchParams(search)
        params.delete('start')
        search = params.size ? '?' + params : ''
      }
      if (artifact) history.pushState(null, '', '#' + (next.viewOnly ? 'view-' : '') + h.id)
      else if (queryEntry) history.pushState(null, '', websiteLink(next, location.href))
      else history.pushState(null, '', location.pathname + search + '#' + encodeState(next))
    }
    loadRoute(next)
  }, [closePanel, home.id, landingOpen, loadRoute, reduced, state.look, state.sky, state.viewOnly])

  useLayoutEffect(() => {
    if (!entry.embed || window.parent === window) return
    const receive = (event: MessageEvent) => {
      const message = readSiteMessage(event, location.origin, window.parent)
      if (!message) return
      switch (message.type) {
        case 'reveal':
        case 'hide': {
          const hidden = message.type === 'hide'
          hostHidden.current = hidden
          const engine = engineRef.current
          if (engine) engine.renderPaused = hidden || canvasCovered.current || engine.canvas.clientWidth === 0
          if (!hidden && document.body.dataset.ready === '1') releaseStreaming.current?.()
          setEmbedHidden(hidden)
          break
        }
        case 'switch-home':
          if ([...HOMES, ...getCustomHomes()].some(({ id }) => id === message.home)) goHome(message.home)
          break
        case 'start-new':
          if (state.viewOnly) break
          draftHistory.current = null
          loadRoute(startingState(draftHome))
          setEditorModel(false)
          setNewBuildCoach(true)
          setPanel('edit')
          break
      }
    }
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || hostHidden.current || presenting) return
      event.preventDefault()
      event.stopPropagation()
      postStudioMessage({ type: 'close' })
    }
    window.addEventListener('message', receive)
    window.addEventListener('keydown', escape, true)
    return () => {
      window.removeEventListener('message', receive)
      window.removeEventListener('keydown', escape, true)
    }
  }, [goHome, loadRoute, presenting, state.viewOnly])

  useEffect(() => {
    const onHashChange = () => {
      const homes = [...HOMES, ...getCustomHomes()]
      const next = artifactState(location.hash, homes) ?? decodeState(location.hash, homes) ?? (queryEntry ? decodeQueryState(location.search, homes) : null)
      if (!next) return
      pendingPhoto.current = null
      landingWork.explore()
      setLandingHomeId(null)
      setLandingEntering(false)
      setHandoffHome(null)
      loadRoute(next)
    }
    const event = queryEntry ? 'popstate' : 'hashchange'
    window.addEventListener(event, onHashChange)
    return () => window.removeEventListener(event, onHashChange)
  }, [landingWork, loadRoute, queryEntry])

  const displayLanding = useCallback((id: string) => {
    setLandingSelection(id)
    landingWork.decoded()
  }, [landingWork])
  const holdLanding = useCallback((held: boolean) => landingWork.pointer(held), [landingWork])

  useLayoutEffect(() => {
    if (landingOpen && landingSelection && landingSelection !== home.id) goHome(landingSelection)
  }, [goHome, home.id, landingOpen, landingSelection])

  useEffect(() => {
    const engine = engineRef.current
    if (!landingEntering || !ready || !engine || home.id !== landingHomeId || home.id !== landingSelection) return
    // A resize while the landing was open can invalidate the cached drawing.
    engine.drawOpeningFrame()
    document.body.dataset.ready = '1'
    setLandingHomeId(null)
  }, [home.id, landingEntering, landingHomeId, landingSelection, ready])

  const stepLanding = (step: number) => {
    landingWork.activity()
    setLandingHomeId((id) => {
      const i = featuredHomes.findIndex((entry) => entry.id === id)
      return featuredHomes[(i + step + featuredHomes.length) % featuredHomes.length].id
    })
  }

  const explorePhoto = (homeId: string, view: ViewSpec, pose: PhotoPose) => {
    presentationReturn.current = null
    if (homeId === home.id) {
      const engine = engineRef.current
      if (ready && engine?.spec?.id === homeId) showPhotoPose(engine, view, pose)
      else pendingPhoto.current = { homeId, view, pose }
      closePanel()
    } else {
      pendingPhoto.current = { homeId, view, pose }
      goHome(homeId, false, view.id)
    }
  }
  const step = (d: number, trigger: HTMLButtonElement) => {
    opener.current = trigger
    goHome(homes[(index + d + homes.length) % homes.length].id)
  }

  const syncEditorHistory = useCallback((history: History) => {
    editHistory.current = history
    const next = history.current
    setDesignSpec(next)
    if (next.id === draftHome.id) { draftHistory.current = history; return }
    setState((s) => {
      if (s.homeId !== next.id) return s
      const interior = hasInteriorPackages(next) ? next.finishes.interior : s.finishes.interior
      const base = hasInteriorPackages(next) ? packageSpec(next, interior).furniture : homeById(next.id).furniture
      const furniture = diffFurniture(base, next.furniture)
      const floors = diffFloorFinishes(homeById(next.id), next)
      return { ...s, floors, finishes: s.finishes.interior === interior ? s.finishes : { ...s.finishes, interior },
        furniture: furniture.length ? furniture : undefined }
    })
  }, [])

  const applyFurniture = (next: HomeSpec, settled?: Promise<void>) => {
    const history = editHistory.current
    if (!history || history.current === next) return
    history.push(next)
    syncEditorHistory(history)
    return engineRef.current?.setFurniture(next, settled).catch(() => flash('The furniture could not load'))
  }

  const stepFurniture = (direction: 'undo' | 'redo') => {
    const history = editHistory.current
    const next = history?.[direction]()
    if (!history || !next) return
    syncEditorHistory(history)
    const engine = engineRef.current
    const styleChanged = engine && hasInteriorPackages(next) && next.finishes.interior !== engine.lib.finishes?.interior
    const request = styleChanged
      ? loadInterior({ ...state.finishes, interior: next.finishes.interior }, state.upgrades, next)
      : engine?.rebuild(next)
    void request?.catch(() => flash('The furniture could not load'))
  }

  const loadInterior = async (finishes: Finishes, upgrades: Upgrades, next: HomeSpec) => {
    const engine = engineRef.current
    if (!engine) return
    const id = finishes.interior
    const living = next.views.find((view) => view.id === 'great' || view.id === 'living')
    if (engine.nav.mode !== 'walk' && living) flyToView(living)
    setLoadingStyle(id)
    try { await engine.setFinishes(finishes, upgrades, true, next) }
    finally { setLoadingStyle((pending) => pending === id ? null : pending) }
  }

  const setConfiguration = (finishes: Finishes, upgrades: Upgrades, keep?: boolean) => {
    const current = editHistory.current?.current
    const engine = engineRef.current
    if (current && hasInteriorPackages(current) && current.finishes.interior !== canonicalInterior(current, finishes.interior)) {
      if (keep === undefined && diffFurniture(packageSpec(current, current.finishes.interior).furniture, current.furniture).length) {
        setStylePrompt({ finishes, upgrades })
        return
      }
      const next = switchFurnitureStyle(current, canonicalInterior(current, finishes.interior), keep ?? true)
      const history = editHistory.current!
      history.push(next)
      syncEditorHistory(history)
      void loadInterior(finishes, upgrades, next).catch(() => flash('The interior could not load'))
    } else void engine?.setFinishes(finishes, upgrades).catch(() => flash('The interior could not load'))
    setState((s) => ({ ...s, finishes, upgrades }))
  }

  const applyExterior = useCallback((exterior: ExteriorDesign) => {
    engineRef.current?.setExterior(exterior)
    setState((s) => ({ ...s, exterior }))
  }, [])

  const changeExterior = useCallback((next: ExteriorDesign) => {
    const { past, future } = exteriorHistory.current
    past.push(state.exterior ?? EMPTY_EXTERIOR)
    future.length = 0
    applyExterior(next)
  }, [state.exterior, applyExterior])

  const stepExterior = (direction: 'undo' | 'redo') => {
    const { past, future } = exteriorHistory.current
    const [from, to] = direction === 'undo' ? [past, future] : [future, past]
    const next = from.pop()
    if (!next) return
    to.push(state.exterior ?? EMPTY_EXTERIOR)
    applyExterior(next)
  }

  const applyOptions = async (next: HomeOptions) => {
    const engine = engineRef.current
    if (!engine || engine.spec?.id !== home.id) return
    await engine.setOptions(next)
    setState((current) => current.homeId === home.id
      ? { ...current, variants: Object.keys(next).length ? next : undefined } : current)
  }

  const currentSurface = (target: SurfaceTarget): string | undefined => {
    const spec = editHistory.current?.current ?? home
    switch (target.category) {
      case 'wall': return String(resolveWallFinish(wallPaint.current, target.face))
      case 'cladding': return state.exterior?.walls?.[target.key] ?? target.inherited
      case 'cabinet': return spec.furniture?.find(({ id }) => id === target.item)?.p?.cabinetFinish as string | undefined
      case 'floor': {
        const room = spec.levels.find(({ id }) => id === target.level)?.rooms.find(({ id }) => id === target.room)
        return room && floorZone(room)
      }
    }
  }

  const applySurface = (target: SurfaceTarget, value?: string) => {
    const history = editHistory.current
    switch (target.category) {
      case 'wall': {
        const current = wallPaint.current
        if (value !== undefined) updateWallPaint(paintWall(current, target.face, Number(value)))
        else if (Object.hasOwn(current.faces, target.face.id)) {
          const faces = { ...current.faces }
          delete faces[target.face.id]
          updateWallPaint({ ...current, faces })
        }
        break
      }
      case 'cladding': {
        const exterior = state.exterior ?? EMPTY_EXTERIOR
        const walls = { ...exterior.walls }
        if (value && value !== target.inherited) walls[target.key] = value
        else delete walls[target.key]
        if (walls[target.key] !== exterior.walls?.[target.key]) changeExterior({ ...exterior, walls })
        break
      }
      case 'cabinet': {
        if (!history || currentSurface(target) === value) break
        const furniture = history.current.furniture?.map((item) => {
          if (item.id !== target.item) return item
          const p = { ...item.p }
          if (value) p.cabinetFinish = value
          else delete p.cabinetFinish
          return { ...item, p }
        })
        if (furniture) void applyFurniture({ ...history.current, furniture })
        break
      }
      case 'floor': {
        if (!history || (value && currentSurface(target) === value)) break
        const original = home.levels.find(({ id }) => id === target.level)?.rooms.find(({ id }) => id === target.room)
        const current = history.current.levels.find(({ id }) => id === target.level)?.rooms.find(({ id }) => id === target.room)
        const floor = value ? value as FloorZone : original?.floor
        if (!current || current.floor === floor) break
        const next = { ...history.current, levels: history.current.levels.map((level) => level.id !== target.level ? level :
          { ...level, rooms: level.rooms.map((room) => room.id === target.room ? { ...room, floor } : room) }) }
        history.push(next)
        syncEditorHistory(history)
        void engineRef.current?.rebuild(next).catch(() => flash('The room finish could not load'))
        break
      }
    }
  }

  const undoSurface = (category: SurfaceCategory) => {
    if (category === 'wall') undoWallPaint()
    else if (category === 'cladding') stepExterior('undo')
    else stepFurniture('undo')
  }
  const canUndoSurface = (category: SurfaceCategory) => category === 'wall' ? !!wallUndo.current.length
    : category === 'cladding' ? !!exteriorHistory.current.past.length : !!editHistory.current?.canUndo

  const flyToView = useCallback((view: ViewSpec) => {
    const engine = engineRef.current
    engine?.flyTo(view)
    setRequestedMode(engine?.nav.mode === view.mode ? null : view.mode)
  }, [])

  const stepView = (delta: number) => {
    const current = home.views.findIndex(({ id }) => id === state.viewId)
    const index = current < 0 ? (delta > 0 ? 0 : home.views.length - 1) : (current + delta + home.views.length) % home.views.length
    const view = home.views[index]
    if (view) flyToView(view)
  }

  useEffect(() => {
    if (!ready || viewerCovered || panel || timeOpen || embedHidden || hideUi || touring || paintActive) return
    const shortcut = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof Element && event.target.closest('input, select, textarea, [contenteditable]'))) return
      if (event.key === 'Escape' && presenting) { event.preventDefault(); setPresenting(false); return }
      if (event.shiftKey) {
        const parallel = projectionKeys[event.code as keyof typeof projectionKeys]
        const perspective = perspectiveKeys[event.code as keyof typeof perspectiveKeys]
        const engine = engineRef.current
        if (parallel) engine?.setProjection(parallel)
        if (perspective) engine?.setMode(perspective)
        if (parallel || perspective) event.preventDefault()
        return
      }
      const view = /^[1-9]$/.test(event.key) ? home.views[Number(event.key) - 1] : undefined
      if (view) { event.preventDefault(); flyToView(view) }
    }
    window.addEventListener('keydown', shortcut, true)
    return () => window.removeEventListener('keydown', shortcut, true)
  }, [ready, viewerCovered, panel, timeOpen, embedHidden, touring, paintActive, presenting, home.views, flyToView])

  function saveConfiguration(): boolean {
    try {
      localStorage.setItem(storageKey, shareCode)
      setHasSaved(true)
      return true
    } catch { return false }
  }

  function restoreConfiguration(): boolean {
    try {
      const saved = decodeState(localStorage.getItem(storageKey) ?? '', homes)
      if (!saved || saved.homeId !== home.id) return false
      if (state.floors || saved.floors || state.variants || saved.variants) { loadRoute(saved); return true }
      exteriorHistory.current = { past: [], future: [] }
      const engine = engineRef.current
      const current = editHistory.current?.current ?? home
      const base = hasInteriorPackages(current)
        ? switchFurnitureStyle(current, saved.finishes.interior, false) : { ...current, furniture: home.furniture }
      const next = withFurnitureEdits(base, saved.furniture)
      editHistory.current = new History(next)
      setDesignSpec(next)
      void (hasInteriorPackages(next) ? engine?.setFinishes(saved.finishes, saved.upgrades, false, next)
        : engine?.setFinishes(saved.finishes, saved.upgrades).then(() => engine.setFurniture(next)))
        ?.catch(() => flash('The interior could not load'))
      wallUndo.current = []
      wallPaint.current = saved.wallPaint
      engineRef.current?.setWallPaint(saved.wallPaint)
      engineRef.current?.setExterior(saved.exterior ?? EMPTY_EXTERIOR)
      void engineRef.current?.setHour(saved.hour)
      const view = home.views.find(({ id }) => id === saved.viewId)
      if (view) flyToView(view)
      engineRef.current?.setProjection(saved.projection ?? null)
      setState((current) => ({ ...saved, viewId: view?.id ?? current.viewId }))
      return true
    } catch { return false }
  }

  const setLook = (look: Look) => setState((s) => ({ ...s, look }))
  const setSky = (sky: SkyMode) => setState((s) => ({ ...s, sky }))

  const setHour = useCallback((hour: number, commit: boolean) => {
    engineRef.current?.queueHour(hour, commit)
  }, [])

  const goMode = (m: NavMode) => {
    if (m === selectedMode && !projection) return
    const engine = engineRef.current
    setBuy(false)
    engine?.setMode(m)
    setRequestedMode(engine?.nav.mode === m ? null : m)
  }

  const startWallPainting = () => {
    engineRef.current?.preloadWallFinishes()
    setEyedropper(false)
    setPainting(true)
    closePanel()
    if (mode !== 'walk' || projection) goMode('walk')
  }

  const changeWallView = (next: WallView) => {
    const engine = engineRef.current
    engine?.setWallView(next)
    if (next !== 'up' && wallView === 'up') engine?.focusFurnitureLevel(buy)
    if (next === 'up') setBuy(false)
    setWallView(next)
  }

  const startBuying = () => {
    if (wallView === 'up') {
      engineRef.current?.setWallView('cutaway')
      setWallView('cutaway')
    }
    engineRef.current?.focusFurnitureLevel(true)
    setBuy(true)
  }

  const finishWallPainting = () => {
    setPainting(false)
    setEyedropper(false)
  }

  const onModeKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const i = modes.findIndex(([m]) => m === selectedMode)
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }
    const offset = offsets[event.key]
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? modes.length - 1
      : offset ? (i + offset + modes.length) % modes.length : null
    if (next === null) return
    event.preventDefault()
    goMode(modes[next][0])
    event.currentTarget.querySelectorAll('button')[next]?.focus()
  }

  const startTour = (interior = false) => {
    engineRef.current?.cancelQueuedHour()
    if (!engineRef.current?.startTour(interior)) { flash('A tour is unavailable for this layout'); return }
    opener.current = tourLaunch.current
    setRequestedMode(null)
    closePanel()
  }

  useEffect(() => {
    if (!touring) return
    focusAfterRender(tourPause.current)
    const close = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') engineRef.current?.stopTour() }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [touring])

  const copyConfigurationLink = async (): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(shareLink.href)
      return true
    } catch { return false }
  }

  const setJoystick = useCallback((x: number, y: number) => {
    if (engineRef.current) engineRef.current.nav.joy = { x, y }
  }, [])

  const brochure = async () => {
    const engine = engineRef.current
    if (!engine || brochureBusy) return
    closePanel()
    engine.stopPhoto()
    setBrochureStage('Preparing the brochure…')
    try {
      const { exportBrochure } = await import('./brochure')
      const msg = await exportBrochure(engine, home, state.finishes, state.exterior ?? EMPTY_EXTERIOR, setBrochureStage, state.upgrades, studyByHome[home.id] ?? DEFAULT_STUDY)
      flash(msg)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      console.error('brochure failed', e)
      flash('Could not prepare the brochure')
    } finally {
      setBrochureStage('')
    }
  }

  const toolActions: HomeTool[] = ([
    { label: 'About this home', Icon: IconInfo, panel: 'info', run: (trigger) => togglePanel('info', trigger) },
    { label: 'Render gallery', Icon: IconHomes, panel: 'gallery', run: (trigger) => openPresentation('gallery', trigger) },
    ...(hasPhotoTour(home.id) ? [{ label: '360° photo tour', Icon: IconOrbit, panel: 'photo-tour' as const, run: (trigger: HTMLElement) => openPresentation('photo-tour', trigger) }] : []),
    { label: 'Ray-traced photo', Icon: IconCamera, panel: 'photo', className: 'photo-btn', disabled: !ready || brochureBusy, run: (trigger) => togglePanel('photo', trigger) },
    { label: 'Materials', Icon: IconMaterials, panel: 'materials', disabled: !ready, run: (trigger) => togglePanel('materials', trigger) },
    ...(home.variants?.length ? [{ label: 'Options', Icon: IconOptions, panel: 'options' as const, disabled: !ready,
      run: (trigger: HTMLElement) => togglePanel('options', trigger) }] : []),
    { label: 'Edit floor plan', Icon: IconEdit, panel: 'edit', className: 'edit-btn', run: (trigger) => { setEditorModel(false); togglePanel('edit', trigger) } },
    { label: 'Download the brochure', Icon: IconBrochure, className: 'brochure-btn', disabled: brochureBusy, busy: brochureBusy, run: brochure },
    { label: 'Share configuration', Icon: IconShare, panel: 'share', run: (trigger) => togglePanel('share', trigger) },
  ] satisfies HomeTool[]).filter(({ panel }) => !state.viewOnly || !panel || panel === 'info' || panel === 'gallery' || panel === 'photo-tour')
  const renderDesktopTool = ({ label, Icon, panel: target, className, disabled, busy, run }: HomeTool) => (
    <button key={label} ref={target === 'info' ? desktopInfo : undefined} className={`act ${className ?? ''}`}
      onClick={(e) => run(e.currentTarget)} disabled={disabled} aria-busy={busy}
      aria-expanded={target ? panel === target : undefined}
      aria-controls={target === 'info' ? 'home-details' : target === 'share' ? 'share-panel' : undefined}
      title={target === 'gallery' || target === 'photo-tour' ? label : undefined}
      aria-haspopup={target === 'photo' || target === 'edit' || target === 'gallery' || target === 'photo-tour' || target === 'share' ? 'dialog' : undefined} aria-label={label}>
      <Icon />
    </button>
  )
  const timeButton = (
    <button className="act time-btn" onClick={(e) => toggleTime(e.currentTarget)} aria-expanded={timeOpen} aria-haspopup="dialog" aria-label="Time of day" aria-description="Includes the Sun study">
      {state.hour < 6 || state.hour > 20.75 ? <IconMoon /> : <IconSun />}
    </button>
  )
  const switcherTitle = (
    <>
      <span className="sw-count">{String(index + 1).padStart(2, '0')} / {String(homes.length).padStart(2, '0')}</span>
      <span className="sw-title">{home.name}</span>
    </>
  )

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div className={`app mode-${mode} ${panel === 'edit' && ready ? `mode-edit ${editorModel ? 'edit-model' : 'edit-plan'}` : ''} ${isTouch ? 'touch' : 'mouse'}${touring ? ' touring' : ''}`}
          inert={embedHidden} data-embed={entry.embed ? '' : undefined} data-new-build={newBuild ? '' : undefined}
          data-projection={projection} data-present={presenting ? '' : undefined} data-configuring={panel === 'design' ? '' : undefined} data-buying={buildAvailable && buy ? '' : undefined}
          data-wall-paint={paintActive ? '' : undefined}
          data-ui={hideUi ? 'hidden' : undefined} data-sheet={panel === 'design' || panel === 'photo' ? 'open' : undefined}>
          {entry.embed && <button className="embed-close glass" aria-label="Back to Cuby Studio" title="Back to Cuby Studio"
            onClick={() => postStudioMessage({ type: 'close' })}><IconClose size={18} /></button>}
          <div className="viewer-ui" inert={viewerCovered || touring} onKeyDown={(event) => {
            if (event.key === 'Escape' && stylePrompt) {
              event.preventDefault()
              setStylePrompt(null)
            } else if (event.key === 'Escape' && (panel || timeOpen)) {
              event.preventDefault()
              closePanel()
            } else if (event.key === 'Escape' && paintActive) {
              event.preventDefault()
              finishWallPainting()
            }
          }}>
            <canvas ref={canvasRef} className="stage" inert={modalToolsOpen} data-landing-cover={landingOpen ? '' : undefined} />
            {ready && !hideUi && !viewerCovered && !touring && !presenting && !state.viewOnly && !panel && !paintActive && !buy && engineRef.current &&
              SHOW_HOTSPOTS && !!(designSpec ?? home).hotspots?.length && <ViewerHotspots key={home.id} engine={engineRef.current}
                hotspots={(designSpec ?? home).hotspots!} views={(designSpec ?? home).views} onView={flyToView} />}
            {!newBuild && buildAvailable && <div className="wall-view-bar">
              <div className="wall-view-tabs glass" role="group" aria-label="Wall view">
                {wallViews.map(([value, label]) => <button key={value} onClick={() => changeWallView(value)}
                  aria-pressed={wallView === value}>{label}</button>)}
              </div>
              {wallView !== 'up' && plan.levels.length > 1 && <select className="wall-view-level glass"
                aria-label="Cutaway level" value={plan.levelId} onChange={(event) => {
                  engineRef.current?.setPlanLevel(event.target.value)
                  engineRef.current?.focusFurnitureLevel(buy)
                }}>
                {plan.levels.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>}
              {!buy && <button className="buy-launch glass" onClick={startBuying} aria-label="Edit furniture and interior">Edit interior</button>}
            </div>}
            {buildAvailable && buy && engineRef.current && designSpec && <Suspense fallback={null}>
              <BuildBuy key={plan.levelId} engine={engineRef.current} spec={designSpec}
                level={designSpec.levels.find(({ id }) => id === plan.levelId) ?? designSpec.levels[0]}
                canUndo={!!editHistory.current?.canUndo} canRedo={!!editHistory.current?.canRedo}
                onStep={stepFurniture} onCommit={applyFurniture} onClose={() => setBuy(false)} onToast={flash} />
            </Suspense>}

            {/* ---------------- top bar ---------------- */}
            <header className="top" inert={modalToolsOpen}>
              <button ref={brandRef} className="brand glass" onClick={(e) => togglePanel('homes', e.currentTarget)} aria-label="All homes" aria-haspopup="dialog">
                <CubyMark size={20} />
                <span className="brand-word">CUBY</span>
              </button>
              {newBuild ? <>
                <div className="new-build-title glass">{designSpec?.id === draftHome.id ? designSpec.name : draftHome.name}</div>
                <button className="new-build-edit glass" disabled={!ready} aria-expanded={panel === 'edit'}
                  onClick={(event) => togglePanel('edit', event.currentTarget)}><IconEdit size={17} /> Floor plan</button>
              </> : <>
              <div className="switcher glass" role="group" aria-label="Switch home plan">
                <button className="sw-arrow" onClick={(e) => step(-1, e.currentTarget)} aria-label="Previous home"><IconPrev /></button>
                <button className="sw-name sw-browse" onClick={(e) => togglePanel('homes', e.currentTarget)} aria-haspopup="dialog">
                  {switcherTitle}
                </button>
                <div className="sw-name sw-current">{switcherTitle}</div>
                <button className="sw-arrow" onClick={(e) => step(1, e.currentTarget)} aria-label="Next home"><IconNext /></button>
              </div>
              <div className="actions glass" role="group" aria-label="Home tools">
                {renderDesktopTool(toolActions[0])}
                {timeButton}
                {toolActions.slice(1).map(renderDesktopTool)}
              </div>
              <div className="mobile-actions glass" role="group" aria-label="Home tools">
                {timeButton}
                <button ref={moreButton} className="act more-btn" onClick={(e) => togglePanel('tools', e.currentTarget)}
                  aria-expanded={toolsOpen} aria-controls="home-tools" aria-haspopup="dialog" aria-label="More home tools">
                  <IconMore />
                </button>
              </div>
              </>}
            </header>

            <AnimatePresence>
              {panel === 'info' && (
                <motion.section key="details" id="home-details" className="card glass" aria-label="Home details"
                  initial={reduced ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reduced ? 0 : -8, transition: reduced ? { duration: 0 } : fade }}
                  transition={spring}>
                  <div className="card-heading">
                    <div>
                      <div className="card-kicker">{home.collection} · {home.tagline}</div>
                      <h1 className="card-title">{home.name}</h1>
                    </div>
                    <button ref={infoClose} className="act" onClick={closePanel} aria-label="Close home details"><IconClose size={18} /></button>
                  </div>
                  <div className="facts">
                    <span><b>{home.facts.beds}</b> bed</span>
                    <span><b>{home.facts.baths}</b> bath</span>
                    <span><b>{home.facts.sqft.toLocaleString()}</b> sq ft</span>
                    <span><b>{feet(home.facts.width)} × {feet(home.facts.depth)}</b></span>
                  </div>
                  <div className="card-more">
                    <p>{home.description}</p>
                    <ul>{(home.facts.extra ?? []).map((e) => <li key={e}>{e}</li>)}</ul>
                    <button className="link" onClick={() => { goMode('plan'); closePanel() }}>See the floor plan →</button>
                    {hasPhotoTour(home.id) && <button className="link" aria-haspopup="dialog"
                      onClick={(event) => openPresentation('photo-tour', opener.current ?? event.currentTarget)}>360° photo tour</button>}
                    <button className="link" aria-haspopup="dialog" onClick={() => setPanel('credits')}>Credits</button>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {/* ---------------- bottom: modes + views ---------------- */}
            {!newBuild && <nav className="bottom" aria-label="Scene controls" inert={modalToolsOpen}>
              {paintActive && (
                <section className="wall-tray glass" aria-label="Paint walls">
                  <div className="wall-tray-head">
                    <strong>{wallFinish(wallSwatch).label}</strong>
                    <button aria-pressed={eyedropper} onClick={() => setEyedropper((value) => !value)}>Eyedropper</button>
                    <button disabled={!wallUndo.current.length} onClick={undoWallPaint}>Undo</button>
                    <button onClick={finishWallPainting}>Done</button>
                  </div>
                  <div className="wall-swatches" role="group" aria-label="Wall finishes">
                    {WALL_FINISHES.map((finish, index) => (
                      <button key={finish.id} title={finish.label} aria-label={finish.label}
                        aria-pressed={!eyedropper && wallSwatch === index}
                        onClick={() => { setWallSwatch(index); setEyedropper(false) }}>
                        <span style={{ background: finish.swatch }} />
                      </button>
                    ))}
                  </div>
                  <p>{eyedropper ? 'Tap a wall to pick up its finish.' : 'Tap a wall to paint. Press and hold to paint the room.'}</p>
                </section>
              )}
              <div className="views glass" aria-label="Views" style={SHOW_VIEWS_BOX ? undefined : { display: 'none' }}>
                <div className="view-bar-actions">
                  <label className="named-view-select"><span>Views</span>
                    <select aria-label="Named views" value={state.viewId ?? ''} onChange={(event) => {
                      const view = home.views.find(({ id }) => id === event.target.value)
                      if (view) flyToView(view)
                    }}>
                      <option value="">Views</option>
                      {home.views.map(({ id, name }, i) => <option key={id} value={id}>{i < 9 ? `${i + 1} · ` : ''}{name}</option>)}
                    </select>
                  </label>
                  <button type="button" aria-label="Previous view" onClick={() => stepView(-1)}><IconPrev size={17} /></button>
                  <button type="button" aria-label="Next view" onClick={() => stepView(1)}><IconNext size={17} /></button>
                  <button ref={tourLaunch} type="button" onClick={() => startTour()} aria-label="Play guided tour"
                    disabled={!ready || panel === 'edit' || panel === 'photo' || brochureBusy}><IconPlay size={17} /></button>
                  {mode === 'orbit' && !projection && <button type="button" aria-pressed={orbitRooms} onClick={() => setOrbitRooms((visible) => !visible)}>Rooms</button>}
                  <button type="button" disabled={!ready || !!panel || timeOpen} onClick={() => setPresenting(true)}>Present</button>
                </div>
                <motion.div ref={viewStrip} className="view-scroll" layoutScroll role="group" aria-label="Viewpoints"
                  onScroll={(e) => updateViewEdges(e.currentTarget)}>
                  {home.views.filter((v) => v.mode === viewMode).map((v, i) => (
                    <motion.button key={v.id} className="chip" aria-pressed={state.viewId === v.id} onClick={() => flyToView(v)}
                      initial={reduced ? false : { opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }} transition={{ ...fade, delay: reduced ? 0 : i * 0.028 }}>
                      {state.viewId === v.id && <Selection id="view-selection" />}
                      <span>{v.name}</span>
                    </motion.button>
                  ))}
                </motion.div>
              </div>
              {ready && (projection === 'top' || (!projection && mode === 'plan')) && plan.levels.length > 1 && (
                <select className="plan-level glass" aria-label="Live plan level" value={plan.levelId}
                  onChange={(event) => engineRef.current?.setPlanLevel(event.target.value)}>
                  {plan.levels.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              )}
              <div className="dock glass">
                <div className="modes" role="radiogroup" aria-label="Navigation mode" onKeyDown={onModeKey}>
                  {modes.map(([m, label, Ico]) => (
                    <button key={m} role="radio" aria-checked={!projection && selectedMode === m} tabIndex={selectedMode === m ? 0 : -1}
                      aria-keyshortcuts={m === 'orbit' ? 'Shift+O' : m === 'walk' ? 'Shift+W' : 'Shift+P'} onClick={() => goMode(m)}>
                      {!projection && selectedMode === m && <Selection id="mode-selection" />}
                      <Ico size={18} /><span>{label}</span>
                    </button>
                  ))}
                </div>
                <label className="projection-select">
                  <IconOrbit size={18} aria-hidden />
                  <span>{projection ? projectionNames[projection] : 'Ortho'}</span>
                  <select aria-label="Orthographic views" value={projection ?? ''} disabled={!ready} onChange={(event) => {
                    const value = event.target.value
                    if (isProjectionMode(value)) engineRef.current?.setProjection(value)
                    else engineRef.current?.setProjection(null)
                  }}>
                    <option value="">Perspective</option>
                    {PROJECTION_MODES.map((mode) => <option value={mode} key={mode}>{projectionNames[mode]}</option>)}
                  </select>
                </label>
                <span className="dock-sep" />
                {!state.viewOnly && <button className="design-btn" disabled={!ready || brochureBusy} aria-expanded={panel === 'design'} aria-haspopup="dialog" onClick={(e) => togglePanel('design', e.currentTarget)}>
                  <IconDesign size={18} /><span>Design</span>
                </button>}
              </div>
            </nav>}

            {/* ---------------- walk HUD ---------------- */}
            {!touring && !toast && !paintActive && !projection && mode === 'walk' && state.viewId === null && room && <div className="room-label">{room}</div>}
            {ready && !touring && !panel && !timeOpen && !projection && mode === 'walk' && isTouch && <Joystick canvas={canvasRef} onChange={setJoystick} />}
            {!projection && <GestureHints hint={hint} />}
            {projection && !presenting && !viewerCovered && !panel && <div className="projection-axes glass"
              aria-label={projectionNames[projection] + ' view axes'}>
              {engineRef.current?.projectionAxes.map((axis, i) =>
                <span key={axis}>{(projection === 'ortho' ? ['↙', '↑', '↘'] : ['→', '↑'])[i]} {axis}</span>)}
            </div>}
            {ready && !touring && !presenting && !viewerCovered && !panel && !timeOpen && !buy && !paintActive &&
              (projection === 'top' || (!projection && (mode === 'plan' || (mode === 'orbit' && orbitRooms)))) && <PlanLabels key={plan.levelId} engine={engineRef.current}
                levelId={plan.levelId} aboveRoof={!projection && mode === 'orbit' && wallView === 'up'}
                onRoom={(room) => {
                  engineRef.current?.flyToRoom(room)
                  setRequestedMode('walk')
                }} />}
            {presenting && <button type="button" className="present-exit glass" autoFocus onClick={() => setPresenting(false)}>Exit Present</button>}

            <Suspense fallback={panel === 'edit' && ready ? <aside className="editor glass" role="status"><div className="drawer-head">Opening floor plan…</div></aside> : null}>
              <AnimatePresence>
                {panel === 'design' && (
                  <DesignDrawer key={`design-${home.id}`} home={home} state={state} engine={ready ? engineRef.current : null} ready={ready} shareLink={shareLink.href}
                    graphics={graphics} onGraphics={changeGraphics} onPerformanceReport={() => setPerformanceOpen(true)}
                    hasSaved={hasSaved} onSave={saveConfiguration} onLoad={restoreConfiguration} onShare={copyConfigurationLink}
                    roomName={room} onStartWallPainting={startWallPainting} canUndoWallPaint={wallUndo.current.length > 0}
                    onUndoWallPaint={undoWallPaint} onWallDefault={(key, finish) => updateWallPaint(paintRoom(wallPaint.current, key, finish))}
                    onChange={setConfiguration} onExterior={changeExterior}
                    loadingStyle={loadingStyle} canUndoInterior={!!editHistory.current?.canUndo} canRedoInterior={!!editHistory.current?.canRedo}
                    onUndoInterior={() => stepFurniture('undo')} onRedoInterior={() => stepFurniture('redo')} onStyleTour={() => startTour(true)}
                    canUndo={exteriorHistory.current.past.length > 0} canRedo={exteriorHistory.current.future.length > 0}
                    onUndo={() => stepExterior('undo')} onRedo={() => stepExterior('redo')}
                    onSky={skyEnabled ? setSky : undefined} onLook={setLook} onClose={closePanel}
                    onSunStudy={ready ? () => { setPanel(null); setTimeOpen(true); setSunOpen(true) } : undefined}
                    onCompare={async (style) => {
                      const engine = engineRef.current
                      if (!engine || engine.spec?.id !== home.id) throw new Error('Scene unavailable')
                      return style ? engine.captureComparison({ ...state.finishes, interior: style }, true)
                        : engine.captureComparison(home.finishes)
                    }} />
                )}
                {panel === 'options' && ready && engineRef.current && <HomeOptionsPanel key={home.id} home={home}
                  options={state.variants ?? EMPTY_OPTIONS} onChange={applyOptions} onClose={closePanel}
                  engine={engineRef.current} onToast={flash} />}
                {panel === 'materials' && ready && engineRef.current && <SurfaceMaterials key={home.id} engine={engineRef.current}
                  current={currentSurface} onApply={applySurface} onUndo={undoSurface} canUndo={canUndoSurface} onClose={closePanel} onToast={flash} />}
                {panel === 'photo' && ready && engineRef.current && <PhotoPanel key={`photo-${home.id}`} engine={engineRef.current} home={home} onClose={closePanel} onToast={flash} />}
                {panel === 'edit' && ready && (!newBuild || designSpec?.id === draftHome.id) && engineRef.current && <EditorPanel
                  key={newBuild ? `build-${routeRevision}` : 'edit'} engine={engineRef.current} home={homes[index] ?? home}
                  newBuild={newBuild} showCoach={newBuildCoach} onDismissCoach={() => setNewBuildCoach(false)} embedded={entry.embed}
                  sharedHistory={editHistory.current ?? undefined} onHistoryChange={syncEditorHistory}
                  exportFinishes={state.finishes} exportOptions={{ exterior: state.exterior, paint: state.wallPaint }}
                  showModel={editorModel} onToggleView={() => setEditorModel((v) => !v)} onClose={closePanel} onToast={flash} onSaveHome={async (saved, isNew) => {
                  if (!await setOverride(saved)) return false
                  if (isCustomHome(saved.id)) setCustomHomes(getCustomHomes())
                  if (isNew) { goHome(saved.id); flash('Saved to My homes') }
                  return true
                }} />}
                {timeOpen && !sunOpen && (
                  <PanelSurface key="time" id="time-panel" className="timecard glass" label={skyEnabled ? 'Light' : 'Time of day'} side="bottom">
                    <TimeControl hour={state.hour} golden={golden} onHour={setHour} />
                    {skyEnabled && <SkyControl sky={state.sky} onSky={setSky} />}
                    <button type="button" className="sun-open" disabled={!ready} onClick={() => setSunOpen(true)}><IconSun size={17} /> Sun study</button>
                  </PanelSurface>
                )}
                {toolsOpen && (
                  <PanelSurface key="tools" id="home-tools" className="tools-sheet glass" label="Home tools" side="bottom" modal>
                    <div className="tool-heading">
                      <h2>Home tools</h2>
                      <button className="act" data-panel-focus onClick={closePanel} aria-label="Close home tools"><IconClose /></button>
                    </div>
                    <div className="tool-rows">
                      {toolActions.map(({ label, Icon, className, disabled, busy, run }) => (
                        <button key={label} className={className} disabled={disabled} aria-busy={busy} onClick={() => {
                          const trigger = moreButton.current?.offsetWidth ? moreButton.current : desktopInfo.current
                          if (trigger) run(trigger)
                        }}>
                          <Icon size={19} /><span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </PanelSurface>
                )}
                {shareOpen && (
                  <PanelSurface key="share" id="share-panel" className="tools-sheet glass" label="Share and export" side="bottom" modal>
                    <div className="tool-heading">
                      <h2>Share and export</h2>
                      <button className="act" data-panel-focus onClick={closePanel} aria-label="Close share and export"><IconClose /></button>
                    </div>
                    <ShareLinks state={state} name={home.name} artifact={artifact} onToast={flash} />
                    <ExportMenu home={designSpec?.id === home.id ? designSpec : home} finishes={state.finishes}
                      options={{ exterior: state.exterior, paint: state.wallPaint }} engine={ready ? engineRef.current : null} onToast={flash} />
                  </PanelSurface>
                )}
                {panel === 'credits' && (
                  <PanelSurface key="credits" id="credits-panel" className="tools-sheet credits-sheet glass" label="Credits" side="bottom" modal>
                    <div className="tool-heading">
                      <h2>Credits</h2>
                      <button className="act" data-panel-focus onClick={closePanel} aria-label="Close credits"><IconClose /></button>
                    </div>
                    <div className="credits-content">
                      <p>Furniture from Sketchfab via Objaverse. Adapted for the studio with mesh and texture optimization, material edits and placement.</p>
                      <ul>
                        {Object.entries(modelCredits).map(([key, { title, author, source, license }]) => (
                          <li key={key}>
                            <a href={source} target="_blank" rel="noreferrer">{title}</a> by {author}
                            {' · '}<a href={license === 'CC0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/by/4.0/'} target="_blank" rel="noreferrer">{license}</a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </PanelSurface>
                )}
              </AnimatePresence>
            </Suspense>
            {stylePrompt && <div className="buy-style-scrim">
              <PanelSurface id="furniture-style-confirm" className="buy-style-confirm glass" label="Switch interior style" modal>
                <h2>Switch interior style?</h2>
                <p>You have custom furniture edits. Choose what to carry over to {interiorPalette(stylePrompt.finishes.interior).label}.</p>
                <div>
                  <button data-panel-focus onClick={() => setStylePrompt(null)}>Cancel</button>
                  <button onClick={() => {
                    setConfiguration(stylePrompt.finishes, stylePrompt.upgrades, false)
                    setStylePrompt(null)
                  }}>Discard edits</button>
                  <button onClick={() => {
                    setConfiguration(stylePrompt.finishes, stylePrompt.upgrades, true)
                    setStylePrompt(null)
                  }}>Keep edits</button>
                </div>
              </PanelSurface>
            </div>}
            {timeOpen && !sunOpen && <div className="scrim" aria-hidden onPointerDown={closePanel} />}
            {timeOpen && sunOpen && ready && !hideUi && !viewerCovered && !touring && engineRef.current && <SunPanel
              key={home.id} engine={engineRef.current} mode={mode} level={plan.levelId}
              settings={studyByHome[home.id] ?? DEFAULT_STUDY}
              onSettings={(settings) => setStudyByHome((previous) => ({ ...previous, [home.id]: settings }))}
              onMode={goMode} onBack={() => setSunOpen(false)} onClose={closePanel} />}
            {(modalToolsOpen || panel === 'credits') && <div className="tools-scrim" aria-hidden onPointerDown={closePanel} />}
          </div>

          {!hideUi && tour && (
            <section className="tour-card glass" aria-label="Guided tour">
              <progress className="tour-progress" value={tour.index + 1} max={tour.count} aria-label="Tour stops" />
              <div className="tour-caption" aria-live="polite">
                <h2>{tour.title}</h2>
                <p>{tour.caption}</p>
              </div>
              <div className="tour-controls">
                <button ref={tourPause} onClick={() => engineRef.current?.toggleTourPause()}>
                  {tour.paused ? <><IconPlay /> Play</> : <><IconPause /> Pause</>}
                </button>
                <button onClick={() => engineRef.current?.skipTour()}>
                  <IconSkip /> {tour.index + 1 === tour.count ? 'Finish' : 'Skip'}
                </button>
                <button className="tour-close" onClick={() => engineRef.current?.stopTour()} aria-label="Exit guided tour">
                  <IconClose />
                </button>
              </div>
            </section>
          )}

          <AnimatePresence onExitComplete={() => {
            if (!landingOpen && landingEntering) {
              setLandingEntering(false)
              setShowLandingProgress(false)
              releaseStreaming.current?.()
            }
          }}>
            {collectionOpen && <Collection key="collection" homes={homes} current={home.id}
              onPick={(id) => goHome(id, true)} onClose={closePanel} onTour={ready && !brochureBusy ? () => startTour() : undefined}
              onGallery={(trigger) => openPresentation('gallery', trigger)} />}
            {brochureBusy && <div key="brochure-progress" className="brochure-progress glass" role="status">{brochureStage}</div>}
            {showingPoster && <LoadingScene key={home.id} home={home} progress={progress} transitioning={handoffHome === home.id} instant={entry.embed} />}
            {landingHomeId && <Landing key="landing" home={homeById(landingHomeId)} entering={landingEntering}
              progress={showLandingProgress ? (ready ? { p: 1, label: 'Opening the scene' } : progress) : null}
              onDisplayed={displayLanding} onPointer={holdLanding} onStep={stepLanding} onExplore={(id) => {
                opener.current = brandRef.current
                setShowLandingProgress(!ready || state.homeId !== id)
                setLandingHomeId(id)
                setLandingSelection(id)
                setLandingEntering(true)
                landingWork.explore()
              }} />}
          </AnimatePresence>
          {presentationOpen && <Suspense fallback={<div className="presentation-loading" role="status">Opening {panel === 'gallery' ? 'render gallery' : 'photo tour'}…</div>}>
            <Presentation initialTour={panel === 'photo-tour' ? home.id : undefined} onClose={closePresentation} onExplore={explorePhoto} />
          </Suspense>}
          {!hideUi && toast && <div className="toast glass" role="status">{toast}</div>}
          {performanceOpen && ready && !viewerCovered && engineRef.current &&
            <PerformancePanel engine={engineRef.current} onClose={() => setPerformanceOpen(false)} />}
        </div>
      </LayoutGroup>
    </MotionConfig>
  )
}

// ---------------------------------------------------------------------------------------------

/** Room names follow the camera without triggering a React render per frame. */
function PlanLabels({ engine, levelId, aboveRoof, onRoom }: {
  engine: Engine | null; levelId: string; aboveRoof: boolean; onRoom: (room: RoomInfo) => void
}) {
  const layer = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const home = engine?.home
  const rooms = useMemo(() => home?.rooms.filter((r) => r.level === levelId && r.area > 2.5) ?? [], [home, levelId])
  useEffect(() => {
    if (!engine) return
    const draw = () => {
      const overlay = layer.current
      if (!overlay) return
      const { width, height, top } = overlay.getBoundingClientRect()
      const controls = overlay.parentElement
      const topBar = controls?.querySelector('.top')?.getBoundingClientRect()
      const dock = controls?.querySelector('.bottom')?.getBoundingClientRect()
      const topLimit = (topBar?.bottom ?? top) - top + 4
      const bottomLimit = (dock?.top ?? top + height) - top - 4
      const candidates = []
      for (const [i, r] of rooms.entries()) {
        const el = refs.current[i]
        if (!el) continue
        const y = aboveRoof ? (home?.bounds.max.y ?? r.floorY) + 0.25 : r.floorY + 0.1
        const v = engine.project({ x: r.center[0], y, z: r.center[1] })
        if (!v) { el.style.visibility = 'hidden'; continue }
        candidates.push({ el, area: r.area, x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height })
      }
      const placed: { left: number; right: number; top: number; bottom: number }[] = []
      for (const { el, x, y } of candidates.sort((a, b) => b.area - a.area)) {
        const halfWidth = el.offsetWidth / 2 + 3, halfHeight = el.offsetHeight / 2 + 2
        const box = { left: x - halfWidth, right: x + halfWidth, top: y - halfHeight, bottom: y + halfHeight }
        const fits = box.left >= 0 && box.right <= width && box.top >= topLimit && box.bottom <= bottomLimit
        const overlaps = placed.some((p) => box.left < p.right && box.right > p.left && box.top < p.bottom && box.bottom > p.top)
        el.style.visibility = fits && !overlaps ? 'visible' : 'hidden'
        if (!fits || overlaps) continue
        placed.push(box)
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
      }
    }
    return engine.observeSceneOverlay(draw)
  }, [engine, rooms, aboveRoof, home])
  return (
    <div className="plan-labels" ref={layer}>
      {rooms.map((room, i) => (
        <button type="button" key={room.id} className="plan-label glass" ref={(el) => { refs.current[i] = el }} onClick={() => onRoom(room)}>
          <b>{room.name}</b><span>{Math.round(room.area * 10.7639)} sq ft</span>
        </button>
      ))}
    </div>
  )
}
