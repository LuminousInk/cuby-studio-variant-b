import type { SurfaceColor, SurfaceColorEditor, SurfaceColors } from '../model/surfaceColor'
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { AnimatePresence, MotionConfig } from 'motion/react'
import type { Engine } from '../engine/Engine'
import { readQualityMode, saveQualityMode, type QualityMode } from '../engine/quality'
import type { RoomInfo } from '../builder/buildHome'
import { PerformancePanel } from './PerformancePanel'
import type { NavSnapshot, NavMode } from '../nav/Navigator'
import type { TourStatus } from '../nav/TourPlayer'
import type { Upgrades } from '../model/configuration'
import type { Finishes, FloorZone, HomeSpec, LevelSpec, ViewSpec } from '../model/spec'
import { emptyWallPaint, paintRoom, paintWall, resolveWallFinish, wallFinish, wallRoomKey, WALL_FINISHES } from '../model/wallFinish'
import type { WallPaint } from '../model/wallFinish'
import { HOME_ORDER, loadAuthoredHome, preloadNextHome, stageHome } from '../model/homes'
import { getCustomHomes, getHomeOverride, isCustomHome, setOverride } from '../model/homes/overrides'
import { canonicalInterior, hasInteriorPackages, packageSpec, releaseInteriorPackages } from '../furniture/interiorPackages'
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
import { decodeState, encodeState, type AppState, type Panel } from './state'
import { hourForHome } from '../engine/sky'
import type { SkyMode } from '../engine/weather'
import type { Look } from '../engine/looks'
import {
  CubyMark, IconBrochure, IconCamera, IconClose, IconCredits, IconDesign, IconEdit, IconExterior, IconHomes, IconMaterials, IconMoon, IconMore, IconNext, IconOptions, IconOrbit, IconPause, IconExpand,
  IconPlan, IconPlay, IconPrev, IconShare, IconSkip, IconSun, IconWalk,
} from './icons'
import { Joystick } from './Joystick'
import { GestureHints } from './GestureHints'
import { useIdleChrome } from './idleChrome'
import { useSceneTransition } from './sceneTransition'
import { artifactConfiguration, artifactLink, ShareLinks, websiteLink } from './ShareLinks'
import { Collection, SkyControl, TimeControl } from './parts'
import { DesignDrawer } from './DesignDrawer'
import { SunPanel } from './SunPanel'
import { studySettings } from '../sun/study'
import type { StudySettings } from '../sun/study'
import { Landing, hasLandingRenders } from './Landing'
import { LandingWork } from './landingWork'
import { LoadingScene } from './LoadingScene'
import { postStudioMessage, readSiteMessage } from './embedProtocol'
import type { OpeningProgress } from '../engine/sceneWork'
import { focusAfterRender, handoffMs, PanelSurface } from './motion'
import { hasPhotoTour, viewFromPose } from './presentationData'
import type { PhotoPose } from './presentationData'
import { artifact, draftId, entry, hideUi, makeDraftHome, readRoute, startingState } from '../studioRoute'
import type { prepareStudioOpening } from '../studioRoute'
import { loadModelCredits } from '../furniture/catalog'
import './styles.css'
import './explore.css'
import './luxury.css'

const ExportMenu = lazy(() => import('./ExportMenu').then(({ ExportMenu }) => ({ default: ExportMenu })))
const CreditsList = lazy(() => loadModelCredits().then((credits) => ({
  default: () => <ul>
    {Object.entries(credits).map(([key, { title, author, source, license }]) => (
      <li key={key}>
        <a href={source} target="_blank" rel="noreferrer">{title}</a> by {author}
        {' · '}<a href={license === 'CC0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/by/4.0/'} target="_blank" rel="noreferrer">{license}</a>
      </li>
    ))}
  </ul>,
})))

const isTouch = matchMedia('(pointer: coarse)').matches
const desktopDockMedia = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)')
const phoneChromeMedia = matchMedia('(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (max-height: 760px)')
const featuredHomes = HOME_ORDER.filter(({ id }) => hasLandingRenders(id))
const modes = [
  ['orbit', 'Exterior', IconExterior, '1', 'O', 'View the exterior'],
  ['walk', 'Walk in', IconWalk, '2', 'W', 'Walk through the home'],
  ['plan', 'Plan', IconPlan, '3', 'P', 'View the floor plan'],
] as const
const designShortcut = '4'
const wallViews = [['up', 'Walls up'], ['cutaway', 'Cutaway'], ['down', 'Walls down']] as const
interface HomeTool {
  label: string
  Icon: typeof IconOrbit
  panel?: NonNullable<Panel>
  className?: string
  disabled?: boolean
  busy?: boolean
  run: (trigger: HTMLButtonElement) => void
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

function useMediaMatch(query: MediaQueryList) {
  const [matches, setMatches] = useState(query.matches)
  useLayoutEffect(() => {
    const update = () => setMatches(query.matches)
    query.addEventListener('change', update)
    update()
    return () => query.removeEventListener('change', update)
  }, [query])
  return matches
}

export function App({ opening }: { opening: Awaited<ReturnType<typeof prepareStudioOpening>> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const brandRef = useRef<HTMLButtonElement>(null)
  const moreButton = useRef<HTMLButtonElement>(null)
  const designButton = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const presentationReturn = useRef<Panel>(null)
  const pendingPhoto = useRef<{ homeId: string; view: ViewSpec; pose: PhotoPose } | null>(null)
  const { veil, changeScene, cancelSceneChange } = useSceneTransition()
  const [state, setState] = useState(opening.state)
  const [routeHome, setRouteHome] = useState(opening.base)
  const pendingRoute = useRef(0)
  const activeHome = useRef(opening.base.id)
  const { queryEntry } = opening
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
  const surfaceColors = useRef(state.colors ?? {})
  const colorHistory = useRef<{ past: SurfaceColors[]; future: SurfaceColors[] }>({ past: [], future: [] })
  const wallUndo = useRef<WallPaint[]>([])
  const [painting, setPainting] = useState(false)
  const [wallSwatch, setWallSwatch] = useState(9)
  const [eyedropper, setEyedropper] = useState(false)
  const exteriorHistory = useRef<{ past: ExteriorDesign[]; future: ExteriorDesign[] }>({ past: [], future: [] })
  const [panel, setPanel] = useState<Panel>(entry.startNew ? 'edit' : null)
  const [landingHomeId, setLandingHomeId] = useState(opening.landingHomeId)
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
  const [chromeHidden, setChromeHidden] = useState(false)
  const [planLabels, setPlanLabels] = useState(false)
  const [tour, setTour] = useState<TourStatus | null>(null)
  const tourPause = useRef<HTMLButtonElement>(null)
  const touring = tour !== null
  const [customHomes, setCustomHomes] = useState(getCustomHomes)
  const homes = [...HOME_ORDER, ...customHomes]
  const newBuild = state.homeId === draftId
  const home = newBuild ? routeHome : getHomeOverride(routeHome) ?? routeHome
  const index = homes.findIndex((h) => h.id === home.id)
  const ready = progress.p >= 1
  useEffect(() => {
    const engine = engineRef.current
    if (!engine || !ready || landingHomeId || embedHidden || entry.embed || newBuild) return
    let canceled = false
    let timer: number | undefined
    let idle: number | undefined
    void engine.whenSettled().then(() => {
      if (canceled) return
      timer = window.setTimeout(() => {
        if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(() => preloadNextHome(home.id))
        else preloadNextHome(home.id)
      }, 1800)
    }).catch(() => {})
    return () => {
      canceled = true
      window.clearTimeout(timer)
      if (idle !== undefined) cancelIdleCallback(idle)
    }
  }, [embedHidden, home.id, landingHomeId, newBuild, ready])
  const skyEnabled = ready && !!engineRef.current?.post.weather
  const collectionOpen = !hideUi && panel === 'homes'
  const presentationOpen = !hideUi && (panel === 'gallery' || panel === 'photo-tour')
  const landingOpen = landingHomeId !== null
  const sceneCovered = landingOpen || collectionOpen || presentationOpen
  const showingPoster = !sceneCovered && (!ready || handoffHome === home.id)
  const viewerCovered = sceneCovered || showingPoster
  const pauseRender = (entry.embed && !ready) || landingOpen || landingEntering || (ready && (collectionOpen || presentationOpen))
  const paintActive = painting && !hideUi && !viewerCovered && !panel && !timeOpen && !touring && mode !== 'plan'
  const selectedMode = requestedMode ?? mode
  const wallControls = ready && !state.viewOnly && mode === 'orbit' && !touring && !paintActive && !brochureBusy
  const overlayAvailable = ready && !hideUi && !chromeHidden && !viewerCovered && !touring && !presenting && !panel && !timeOpen && !paintActive && !buy

  const desktopDock = useMediaMatch(desktopDockMedia)
  const phoneChrome = useMediaMatch(phoneChromeMedia)
  const chromeIdle = useIdleChrome(phoneChrome && !embedHidden && !hideUi && (overlayAvailable || touring || presenting))
  const dockShortcuts = desktopDock && overlayAvailable && !embedHidden && !newBuild

  useEffect(() => {
    setPlanLabels(false)
  }, [home.id, mode])

  useEffect(() => {
    if (!overlayAvailable) setPlanLabels(false)
  }, [overlayAvailable])

  useEffect(() => {
    if (!overlayAvailable || !planLabels) return
    let timer = 0
    const activity = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setPlanLabels(false), 6000)
    }
    const events = ['pointerdown', 'pointermove', 'keydown', 'focusin', 'wheel'] as const
    activity()
    for (const event of events) window.addEventListener(event, activity, { passive: true })
    return () => {
      window.clearTimeout(timer)
      for (const event of events) window.removeEventListener(event, activity)
    }
  }, [overlayAvailable, planLabels])

  const buildAvailable = ready && !state.viewOnly && mode === 'orbit' && !panel && !timeOpen && !touring && !paintActive && !brochureBusy
  const toolsOpen = panel === 'tools'
  const viewsMenuOpen = panel === 'views'
  const shareOpen = panel === 'share'
  const modalToolsOpen = toolsOpen || viewsMenuOpen || shareOpen || panel === 'credits'
  const canvasCovered = useRef(false)
  const golden = hourForHome(home, 'golden')
  const storageKey = `cuby.configuration.${home.id}`
  const shareCode = useMemo(() => encodeState(state), [state])
  const address = location.href
  const shareLink = useMemo(() => {
    const link = artifact ? artifactLink(state, artifact, shareCode) : queryEntry ? websiteLink(state, address) : new URL(address)
    link.searchParams.delete('projection')
    if (!artifact && !queryEntry) link.hash = shareCode
    return link
  }, [address, queryEntry, shareCode, state])
  const pendingPersistence = useRef<{ cancel: () => void; flush: () => void } | null>(null)

  useEffect(() => {
    try { setHasSaved(!!localStorage.getItem(storageKey)) }
    catch { setHasSaved(false) }
  }, [storageKey])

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
      let engine: Engine
      try {
        const { Engine } = await import('../engine/Engine')
        // The module can finish loading after the user starts another swipe.
        if (landingWork.background && !await landingWork.next(lifetime.signal)) return
        if (lifetime.signal.aborted || !canvasRef.current) return
        engine = new Engine(canvasRef.current, {
          qualityMode: graphics,
          embed: entry.embed,
          resume: scheduled ? () => landingWork.next(lifetime.signal) : undefined,
        })
      } catch (error) {
        if (lifetime.signal.aborted) return
        console.error('Graphics initialization failed', error)
        setProgress({ p: 0, label: 'WebGL 2 could not start' })
        if (entry.embed) postStudioMessage({ type: 'error', message: 'WebGL 2 could not start' })
        return
      }
      engine.events.onQualityReduced = () => showGraphicsNotice(engine, true)
      engine.renderPaused = hostHidden.current || canvasCovered.current || engine.canvas.clientWidth === 0
      engine.events.onPlanChange = (levels, levelId) => setPlan({ levels, levelId })
      engine.events.onModeChange = (m) => { setMode(m); setRequestedMode(null) }
      engine.events.onRoomChange = (r) => setRoom(r)
      engine.events.onViewChange = (viewId) => setState((s) => s.viewId === viewId ? s : { ...s, viewId })
      engine.events.onHour = (hour, committed) => {
        if (committed) setState((s) => s.hour === hour ? s : { ...s, hour })
      }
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
  }, [graphics, landingWork]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { engineRef.current?.setLook(state.look) }, [sceneStarted, state.look])
  useEffect(() => { engineRef.current?.setSkyMode(state.sky) }, [sceneStarted, state.sky])

  // Hold the poster until the updated lighting and camera have reached the canvas.
  useEffect(() => {
    const engine = engineRef.current
    if (!sceneStarted || !engine) return
    const load = new AbortController()
    const current = () => !load.signal.aborted && engineRef.current === engine
    let frame = 0
    let sceneReady = false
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
      sceneReady = true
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
          if (current() && !sceneReady && p < 1) setProgress({ p, label })
        }
        reportEmbed('data', 3)
        const spec = newBuild ? draftHistory.current?.current ?? (await loadEditor()).newBuildPlan(home) : home
        if (!current()) return
        if (newBuild) reportEmbed('data', 5)
        await engine.loadHome(withFloorFinishes(spec, state.floors), state.finishes, state.viewId ?? undefined, state.upgrades,
          null, state.exterior, wallPaint.current, opening, state.variants, state.colors ?? {})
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
    const scheduledAddress = location.href
    const cancel = () => {
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', flush)
      if (pendingPersistence.current?.cancel === cancel) pendingPersistence.current = null
    }
    const flush = () => {
      cancel()
      // Back/Forward or a link may change the route before React handles it.
      if (location.href !== scheduledAddress) return
      if (artifact) {
        let hash = '#' + (state.viewOnly ? 'view-' : '') + shareCode
        if (!state.viewOnly) {
          try {
            const key = artifactConfiguration(state.homeId)
            if (localStorage.getItem(key) !== shareCode) localStorage.setItem(key, shareCode)
            if (localStorage.getItem('cuby.artifact.last-home') !== state.homeId) {
              localStorage.setItem('cuby.artifact.last-home', state.homeId)
            }
            hash = '#' + state.homeId
          } catch { /* Continue with this session. */ }
        }
        if (!entry.embed && location.hash !== hash) history.replaceState(null, '', hash)
      } else if (queryEntry) {
        const url = websiteLink(state, scheduledAddress, entry.embed)
        if (url.href !== scheduledAddress) history.replaceState(null, '', url)
      } else if (location.hash !== '#' + shareCode) {
        history.replaceState(null, '', location.pathname + location.search + '#' + shareCode)
      }
    }
    const timer = window.setTimeout(flush, 250)
    pendingPersistence.current = { cancel, flush }
    window.addEventListener('pagehide', flush)
    return cancel
  }, [landingOpen, newBuild, queryEntry, ready, shareCode, state])

  const flash = useCallback((msg: string, duration = 2200) => {
    setToast(msg)
    setTimeout(() => setToast((current) => current === msg ? null : current), duration)
  }, [])

  function showGraphicsNotice(engine: Engine, adjusted = false) {
    if (hideUi || graphicsNotice.current || !engine.quality.desktop || engine.gpu.software ||
      graphics !== 'auto' || (!adjusted && engine.quality.tier === 'high')) return
    graphicsNotice.current = true
    flash('Auto selected lighter graphics for this GPU.', 3500)
  }

  useEffect(() => {
    if (ready && !landingOpen && engineRef.current) showGraphicsNotice(engineRef.current)
  }, [ready, landingOpen, sceneStarted]) // eslint-disable-line react-hooks/exhaustive-deps

  function changeGraphics(next: QualityMode) {
    if (next === graphics || !ready) return
    pendingPersistence.current?.flush()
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

  function storeColors(next: SurfaceColors) {
    surfaceColors.current = next
    engineRef.current?.setSurfaceColors(next)
    setState((current) => ({ ...current, colors: Object.keys(next).length ? next : undefined }))
  }

  function previewColor(key: keyof SurfaceColors, value?: SurfaceColor) {
    const engine = engineRef.current
    if (engine?.spec?.id !== home.id) return
    engine.setSurfaceColors(value ? { ...surfaceColors.current, [key]: value } : surfaceColors.current, !!value)
  }

  function changeColor(key: keyof SurfaceColors, value?: SurfaceColor) {
    const current = surfaceColors.current
    const previous = current[key]
    if (previous?.hex === value?.hex && previous?.finish === value?.finish) {
      engineRef.current?.setSurfaceColors(current)
      return
    }
    const history = colorHistory.current
    history.past = [...history.past.slice(-39), current]
    history.future.length = 0
    const next = { ...current }
    if (value) next[key] = value
    else delete next[key]
    storeColors(next)
  }

  function stepColor(direction: 'undo' | 'redo') {
    const { past, future } = colorHistory.current
    const [from, to] = direction === 'undo' ? [past, future] : [future, past]
    const previous = from.pop()
    if (!previous) return
    to.push(surfaceColors.current)
    storeColors(previous)
  }

  const colorEditor: SurfaceColorEditor = {
    colors: state.colors ?? {}, preview: previewColor, change: changeColor,
    undo: () => stepColor('undo'), redo: () => stepColor('redo'),
    canUndo: !!colorHistory.current.past.length, canRedo: !!colorHistory.current.future.length,
  }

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

  // The sheet and photo panel can lose focus when the canvas is used.
  useEffect(() => {
    if (panel !== 'photo' && panel !== 'design') return
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closePanel()
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [panel, closePanel])

  const togglePanel = (next: Panel, trigger: HTMLElement) => {
    if (panel === next) { closePanel(); return }
    opener.current = trigger
    if (next !== 'tools') setBuy(false)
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
    focusAfterRender(opener.current)
    opener.current = null
  }, [panel, timeOpen, viewerCovered, touring])

  useEffect(() => {
    if (!handoffHome) return
    const timer = setTimeout(() => setHandoffHome(null), handoffMs)
    return () => clearTimeout(timer)
  }, [handoffHome])

  const loadRoute = useCallback((next: AppState, base: HomeSpec) => {
    pendingPersistence.current?.cancel()
    pendingRoute.current++
    if (activeHome.current !== base.id) releaseInteriorPackages(activeHome.current)
    activeHome.current = base.id
    setRouteHome(base)
    if (pendingPhoto.current?.homeId !== next.homeId) pendingPhoto.current = null
    engineRef.current?.cancelQueuedHour()
    document.body.dataset.ready = '0'
    setRequestedMode(null)
    setProgress({ p: 0, label: 'Preparing scene' })
    setPainting(false)
    setEyedropper(false)
    setPresenting(false)
    setChromeHidden(false)
    setPlanLabels(false)
    setWallView('up')
    setBuy(false)
    setStylePrompt(null)
    editHistory.current = null
    setDesignSpec(null)
    wallUndo.current = []
    colorHistory.current = { past: [], future: [] }
    surfaceColors.current = next.colors ?? {}
    wallPaint.current = next.wallPaint
    exteriorHistory.current = { past: [], future: [] }
    const engine = engineRef.current
    if (engine?.spec?.id === next.homeId && engine.wallView !== 'up') engine.setWallView('up')
    setState(next)
    setRouteRevision((revision) => revision + 1)
    closePanel()
  }, [closePanel])

  const goHome = useCallback(async (id: string, fromCollection = false, viewId: string | null = null) => {
    const ticket = ++pendingRoute.current
    if (id === home.id) { closePanel(); return }
    let authored: HomeSpec
    try { authored = await loadAuthoredHome(id) }
    catch { if (ticket === pendingRoute.current) flash('The home could not load'); return }
    if (ticket !== pendingRoute.current) return
    const base = stageHome(authored)
    const h = getHomeOverride(base) ?? base
    setHandoffHome(fromCollection ? h.id : null)
    const next: AppState = {
      homeId: h.id, finishes: { ...h.finishes }, upgrades: {}, wallPaint: emptyWallPaint(),
      hour: hourForHome(h), viewId, look: state.look, sky: state.sky, viewOnly: state.viewOnly,
    }
    pendingPersistence.current?.flush()
    if (!landingOpen && !entry.embed) {
      let search = location.search
      if (home.id === draftId) {
        const params = new URLSearchParams(search)
        params.delete('start')
        search = params.size ? '?' + params : ''
      }
      if (artifact) history.pushState(null, '', '#' + (next.viewOnly ? 'view-' : '') + h.id)
      else if (queryEntry) history.pushState(null, '', websiteLink(next, location.href))
      else history.pushState(null, '', location.pathname + search + '#' + encodeState(next))
    }
    loadRoute(next, base)
  }, [closePanel, flash, home.id, landingOpen, loadRoute, state.look, state.sky, state.viewOnly])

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
          if ([...HOME_ORDER, ...getCustomHomes()].some(({ id }) => id === message.home)) {
            cancelSceneChange()
            goHome(message.home)
          }
          break
        case 'start-new':
          if (state.viewOnly) break
          cancelSceneChange()
          draftHistory.current = null
          {
            const ticket = ++pendingRoute.current
            void makeDraftHome().then((base) => {
              if (ticket !== pendingRoute.current) return
              loadRoute(startingState(base), base)
              setEditorModel(false)
              setNewBuildCoach(true)
              setPanel('edit')
            }).catch(() => { if (ticket === pendingRoute.current) flash('The home could not load') })
          }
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
  }, [cancelSceneChange, flash, goHome, loadRoute, presenting, state.viewOnly])

  useEffect(() => {
    const onHashChange = async () => {
      pendingPersistence.current?.cancel()
      const ticket = ++pendingRoute.current
      cancelSceneChange()
      try {
        const route = await readRoute(location.hash, location.search, [...HOME_ORDER, ...getCustomHomes()], queryEntry, () => ticket === pendingRoute.current)
        if (!route || ticket !== pendingRoute.current) return
        pendingPhoto.current = null
        landingWork.explore()
        setLandingHomeId(null)
        setLandingEntering(false)
        setHandoffHome(null)
        loadRoute(route.state, route.base)
      } catch { if (ticket === pendingRoute.current) flash('The home could not load') }
    }
    const event = queryEntry ? 'popstate' : 'hashchange'
    window.addEventListener(event, onHashChange)
    return () => window.removeEventListener(event, onHashChange)
  }, [cancelSceneChange, flash, landingWork, loadRoute, queryEntry])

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

  const selectLanding = (id: string) => {
    landingWork.activity()
    setLandingHomeId(id)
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
    closePanel()
    changeScene(() => goHome(homes[(index + d + homes.length) % homes.length].id))
  }

  const syncEditorHistory = useCallback((history: History) => {
    editHistory.current = history
    const next = history.current
    setDesignSpec(next)
    if (next.id === draftId) { draftHistory.current = history; return }
    setState((s) => {
      if (s.homeId !== next.id) return s
      const interior = hasInteriorPackages(next) ? next.finishes.interior : s.finishes.interior
      const original = getHomeOverride(routeHome) ?? routeHome
      const base = hasInteriorPackages(next) ? packageSpec(next, interior).furniture : original.furniture
      const furniture = diffFurniture(base, next.furniture)
      const floors = diffFloorFinishes(original, next)
      return { ...s, floors, finishes: s.finishes.interior === interior ? s.finishes : { ...s.finishes, interior },
        furniture: furniture.length ? furniture : undefined }
    })
  }, [routeHome])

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
    setRequestedMode(view.mode)
    changeScene(() => {
      engineRef.current?.flyTo(view, true)
      setRequestedMode(null)
    })
  }, [changeScene])

  const flyToRoom = (room: RoomInfo) => {
    setRequestedMode('walk')
    changeScene(() => {
      engineRef.current?.flyToRoom(room, true)
      setRequestedMode(null)
    })
  }

  const goMode = useCallback((next: NavMode) => {
    if (next === selectedMode) return
    setBuy(false)
    setRequestedMode(next)
    changeScene(() => {
      engineRef.current?.setMode(next, true)
      setRequestedMode(null)
    })
  }, [changeScene, selectedMode])

  const siteViews = engineRef.current?.spec?.id === home.id ? engineRef.current?.siteViews : undefined
  const sceneViews = siteViews ? [...home.views, ...siteViews] : home.views
  const stepView = (delta: number) => {
    const current = sceneViews.findIndex(({ id }) => id === state.viewId)
    const index = current < 0 ? (delta > 0 ? 0 : sceneViews.length - 1) : (current + delta + sceneViews.length) % sceneViews.length
    const view = sceneViews[index]
    if (view) flyToView(view)
  }

  useEffect(() => {
    if (!ready || viewerCovered || panel || timeOpen || embedHidden || hideUi || touring || paintActive) return
    const shortcut = (event: globalThis.KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
          target?.closest('input, select, textarea, [contenteditable]')) return
      if (event.key === 'Escape' && presenting) { event.preventDefault(); setPresenting(false); return }
      if (event.key === 'Escape' && chromeHidden) { event.preventDefault(); setChromeHidden(false); return }
      if (event.shiftKey) {
        const perspective = modes.find(([, , , , letter]) => `Key${letter}` === event.code)
        // Shift+W enters Walk from the other modes and sprints once in Walk.
        if (perspective && (perspective[0] !== 'walk' || selectedMode !== 'walk')) {
          event.preventDefault()
          goMode(perspective[0])
        }
        return
      }
      if (!dockShortcuts || event.repeat) return
      if (event.key === designShortcut && designButton.current && !designButton.current.disabled) {
        event.preventDefault()
        designButton.current.click()
        return
      }
      const index = modes.findIndex(([, , , key]) => key === event.key)
      if (index === -1) return
      event.preventDefault()
      goMode(modes[index][0])
      target?.closest('.modes')?.querySelectorAll('button')[index]?.focus()
    }
    window.addEventListener('keydown', shortcut, true)
    return () => window.removeEventListener('keydown', shortcut, true)
  }, [ready, viewerCovered, panel, timeOpen, embedHidden, touring, paintActive, presenting, chromeHidden, dockShortcuts, goMode, selectedMode])

  function saveConfiguration(): boolean {
    try {
      localStorage.setItem(storageKey, shareCode)
      setHasSaved(true)
      return true
    } catch { return false }
  }

  function restoreConfiguration(): boolean {
    try {
      const saved = decodeState(localStorage.getItem(storageKey) ?? '', [routeHome])
      if (!saved || saved.homeId !== home.id) return false
      if (state.floors || saved.floors || state.variants || saved.variants) { loadRoute(saved, routeHome); return true }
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
      colorHistory.current = { past: [], future: [] }
      surfaceColors.current = saved.colors ?? {}
      engine?.setSurfaceColors(surfaceColors.current)
      wallPaint.current = saved.wallPaint
      engineRef.current?.setWallPaint(saved.wallPaint)
      engineRef.current?.setExterior(saved.exterior ?? EMPTY_EXTERIOR)
      void engineRef.current?.setHour(saved.hour)
      const view = sceneViews.find(({ id }) => id === saved.viewId)
      if (view) flyToView(view)
      setState((current) => ({ ...saved, viewId: view?.id ?? current.viewId }))
      return true
    } catch { return false }
  }

  const setLook = (look: Look) => setState((s) => ({ ...s, look }))
  const setSky = (sky: SkyMode) => setState((s) => ({ ...s, sky }))

  const setHour = useCallback((hour: number, commit: boolean) => {
    engineRef.current?.queueHour(hour, commit)
  }, [])

  const startWallPainting = () => {
    engineRef.current?.preloadWallFinishes()
    setEyedropper(false)
    setPainting(true)
    closePanel()
    if (mode !== 'walk') goMode('walk')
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
    opener.current = moreButton.current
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
      const msg = await exportBrochure(engine, home, state.finishes, state.exterior ?? EMPTY_EXTERIOR, setBrochureStage, state.upgrades, studyByHome[home.id] ?? studySettings(engine), state.colors)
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
    { label: 'Views', Icon: IconOrbit, panel: 'views', disabled: !ready, run: (trigger) => togglePanel('views', trigger) },
    { label: 'Present', Icon: IconExpand, disabled: !ready, run: () => { closePanel(); setPresenting(true) } },
    ...(mode === 'plan' ? [{
      label: 'Room labels', Icon: IconPlan, disabled: !ready, run: () => { closePanel(); setPlanLabels(true) },
    }] : []),
    { label: 'Previous home', Icon: IconPrev, run: (trigger) => step(-1, trigger) },
    { label: 'Next home', Icon: IconNext, run: (trigger) => step(1, trigger) },
    { label: 'Hide controls', Icon: IconExpand, run: () => { closePanel(); setChromeHidden(true) } },
    { label: 'Credits', Icon: IconCredits, run: (trigger) => togglePanel('credits', trigger) },
    { label: 'Render gallery', Icon: IconHomes, panel: 'gallery', run: (trigger) => openPresentation('gallery', trigger) },
    ...(hasPhotoTour(home.id) ? [{ label: '360° photo tour', Icon: IconOrbit, panel: 'photo-tour' as const, run: (trigger: HTMLElement) => openPresentation('photo-tour', trigger) }] : []),
    { label: 'Ray-traced photo', Icon: IconCamera, panel: 'photo', className: 'photo-btn', disabled: !ready || brochureBusy, run: (trigger) => togglePanel('photo', trigger) },
    { label: 'Materials', Icon: IconMaterials, panel: 'materials', disabled: !ready, run: (trigger) => togglePanel('materials', trigger) },
    ...(home.variants?.length ? [{ label: 'Options', Icon: IconOptions, panel: 'options' as const, disabled: !ready,
      run: (trigger: HTMLElement) => togglePanel('options', trigger) }] : []),
    { label: 'Edit floor plan', Icon: IconEdit, panel: 'edit', className: 'edit-btn', run: (trigger) => { setEditorModel(false); togglePanel('edit', trigger) } },
    { label: 'Download the brochure', Icon: IconBrochure, className: 'brochure-btn', disabled: brochureBusy, busy: brochureBusy, run: brochure },
    { label: 'Share configuration', Icon: IconShare, panel: 'share', run: (trigger) => togglePanel('share', trigger) },
  ] satisfies HomeTool[]).filter(({ panel }) => !state.viewOnly || !panel || panel === 'views' || panel === 'gallery' || panel === 'photo-tour')
  const timeButton = (
    <button className="act time-btn" onClick={(e) => toggleTime(e.currentTarget)} aria-expanded={timeOpen} aria-haspopup="dialog" aria-label="Time of day" aria-description="Includes the Sun study">
      {state.hour < 6 || state.hour > 20.75 ? <IconMoon size={18} /> : <IconSun size={18} />}
      <span>Time</span>
    </button>
  )
  const planLevel = (view: 'cutaway' | 'plan') => <select aria-label={view === 'cutaway' ? 'Cutaway level' : 'Live plan level'} value={plan.levelId} onChange={(event) => {
    const engine = engineRef.current
    engine?.setPlanLevel(event.target.value)
    if (view === 'cutaway') engine?.focusFurnitureLevel(buy)
  }}>
    {plan.levels.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
  </select>
  const wallControlGroup = <div className="wall-view-tabs" role="group" aria-label="Wall view">
    {wallViews.map(([value, label]) => <button key={value} onClick={() => {
      changeWallView(value)
      closePanel()
    }} aria-pressed={wallView === value}>{label}</button>)}
  </div>
  return (
    <MotionConfig reducedMotion="user">
        <div className={`app mode-${mode} ${panel === 'edit' && ready ? `mode-edit ${editorModel ? 'edit-model' : 'edit-plan'}` : ''} ${isTouch ? 'touch' : 'mouse'}${touring ? ' touring' : ''}`}
          inert={embedHidden} data-embed={entry.embed ? '' : undefined} data-new-build={newBuild ? '' : undefined}
          data-present={presenting ? '' : undefined} data-configuring={panel === 'design' ? '' : undefined} data-buying={buildAvailable && buy ? '' : undefined}
          data-wall-paint={paintActive ? '' : undefined} data-chrome-idle={chromeIdle ? '' : undefined}
          data-chrome-hidden={chromeHidden ? '' : undefined}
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
            {buildAvailable && buy && engineRef.current && designSpec && <Suspense fallback={null}>
              <BuildBuy key={plan.levelId} engine={engineRef.current} spec={designSpec}
                level={designSpec.levels.find(({ id }) => id === plan.levelId) ?? designSpec.levels[0]}
                canUndo={!!editHistory.current?.canUndo} canRedo={!!editHistory.current?.canRedo}
                onStep={stepFurniture} onCommit={applyFurniture} onClose={() => setBuy(false)} onToast={flash} />
            </Suspense>}

            {/* ---------------- top bar ---------------- */}
            <header className={`top${newBuild ? '' : ' luxury-top'}`} inert={modalToolsOpen || chromeIdle}>
              {newBuild ? <>
                <button ref={brandRef} className="brand glass" onClick={(e) => togglePanel('homes', e.currentTarget)} aria-label="All homes" aria-haspopup="dialog"><CubyMark size={20} /></button>
                <div className="new-build-title glass">{designSpec?.id === draftId ? designSpec.name : routeHome.name}</div>
                <button className="new-build-edit glass" disabled={!ready} aria-expanded={panel === 'edit'}
                  onClick={(event) => togglePanel('edit', event.currentTarget)}><IconEdit size={17} /> Floor plan</button>
              </> : <div className="home-bar glass">
                <button ref={brandRef} className="home-switch" onClick={(e) => togglePanel('homes', e.currentTarget)}
                  aria-label="All homes" aria-haspopup="dialog">
                  <CubyMark size={18} /><span>{home.name}</span><IconNext size={13} />
                </button>
                {timeButton}
                <button ref={moreButton} className="act more-btn" onClick={(e) => togglePanel('tools', e.currentTarget)}
                  aria-expanded={toolsOpen || viewsMenuOpen} aria-controls={viewsMenuOpen ? "viewer-views" : "home-tools"} aria-haspopup="dialog" aria-label="More home tools"><IconMore /></button>
              </div>}
            </header>

            {/* ---------------- bottom: modes + views ---------------- */}
            {!newBuild && <nav className="bottom" aria-label="Scene controls" inert={modalToolsOpen || chromeIdle}>
              {paintActive && (
                <section className="wall-tray glass" aria-label="Paint walls">
                  <div className="wall-tray-head">
                    <strong>{wallFinish(wallSwatch).label}</strong>
                    <button aria-pressed={eyedropper} onClick={() => setEyedropper((value) => !value)}>Eyedropper</button>
                    <button disabled={!wallUndo.current.length} onClick={undoWallPaint}>Undo</button>
                    <button onClick={finishWallPainting}>Done</button>
                  </div>
                  <div className="wall-swatches" role="group" aria-label="Wall finishes">
                    {WALL_FINISHES.map((finish, index) => ({ finish, index })).filter(({ finish }) => finish.surface !== 'limewash' && finish.surface !== 'venetian').map(({ finish, index }) => (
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
              <div className="dock glass" data-ready={ready && !viewerCovered && !embedHidden ? '' : undefined}>
                <div className="modes" role="radiogroup" aria-label="Navigation mode" onKeyDown={onModeKey}>
                  {modes.map(([m, label, Ico, key, letter, tip]) => (
                    <button key={m} role="radio" aria-label={label} aria-checked={mode === m} tabIndex={selectedMode === m ? 0 : -1}
                      aria-keyshortcuts={desktopDock ? `${key} Shift+${letter}` : `Shift+${letter}`} onClick={() => goMode(m)}>
                      <Ico size={18} /><span>{label}</span>
                      <kbd aria-hidden="true">{key}</kbd><small className="dock-tip" aria-hidden="true">{tip}</small>
                    </button>
                  ))}
                </div>
                <button ref={designButton} className="design-btn" aria-label="Design" disabled={!!state.viewOnly || !ready || brochureBusy}
                  aria-expanded={panel === 'design'} aria-haspopup="dialog" aria-keyshortcuts={desktopDock ? designShortcut : undefined}
                  onClick={(e) => togglePanel('design', e.currentTarget)}>
                  <IconDesign size={18} /><span>Design</span>
                  <kbd aria-hidden="true">{designShortcut}</kbd><small className="dock-tip" aria-hidden="true">Open design options</small>
                </button>
              </div>
            </nav>}

            {!hideUi && !newBuild && <GestureHints available={overlayAvailable} idle={chromeIdle} mode={mode} touch={isTouch} />}
            {/* ---------------- walk HUD ---------------- */}
            {overlayAvailable && mode === 'walk' && isTouch && <Joystick canvas={canvasRef} onChange={setJoystick} />}
            {overlayAvailable && planLabels && mode === 'plan' &&
              <PlanLabels key={plan.levelId} idle={chromeIdle} engine={engineRef.current} levelId={plan.levelId} onRoom={(room) => {
                flyToRoom(room)
                setPlanLabels(false)
              }} />}
            {presenting && <button type="button" className="present-exit glass" aria-label="Exit Present" autoFocus inert={chromeIdle}
              onClick={() => { setPresenting(false); focusAfterRender(moreButton.current) }}><IconClose size={19} /></button>}
            {chromeHidden && <button type="button" className="restore-chrome glass" aria-label="Show controls" autoFocus
              onClick={() => { setChromeHidden(false); focusAfterRender(moreButton.current) }}><IconExpand size={18} /></button>}

            <Suspense fallback={panel === 'edit' && ready ? <aside className="editor glass" role="status"><div className="drawer-head">Opening floor plan…</div></aside> : null}>
              <AnimatePresence>
                {panel === 'design' && (
                  <DesignDrawer key={`design-${home.id}`} home={home} state={state} engine={ready ? engineRef.current : null} ready={ready} shareLink={shareLink.href}
                    colorEditor={colorEditor} graphics={graphics} onGraphics={changeGraphics} onPerformanceReport={() => setPerformanceOpen(true)}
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
                  colorEditor={colorEditor} current={currentSurface} onApply={applySurface} onUndo={undoSurface} canUndo={canUndoSurface} onClose={closePanel} onToast={flash} />}
                {panel === 'photo' && ready && engineRef.current && <PhotoPanel key={`photo-${home.id}`} engine={engineRef.current} home={home} onClose={closePanel} onToast={flash} />}
                {panel === 'edit' && ready && (!newBuild || designSpec?.id === draftId) && engineRef.current && <EditorPanel
                  key={newBuild ? `build-${routeRevision}` : 'edit'} engine={engineRef.current} home={isCustomHome(routeHome.id) ? home : routeHome}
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
                    <div className="tool-view-controls">
                      {wallControls && <>
                        {wallControlGroup}
                        {wallView !== 'up' && plan.levels.length > 1 && planLevel('cutaway')}
                      </>}
                      {mode === 'plan' && plan.levels.length > 1 && planLevel('plan')}
                    </div>
                    <div className="tool-rows">
                      {wallControls && !buy && <button type="button" onClick={() => { closePanel(); startBuying() }}>
                        <IconDesign size={19} /><span>Edit interior</span>
                      </button>}
                      {toolActions.map(({ label, Icon, className, disabled, busy, run }) => (
                        <button key={label} className={className} disabled={disabled} aria-busy={busy} onClick={() => {
                          if (!moreButton.current) return
                          setBuy(false)
                          run(moreButton.current)
                        }}><Icon size={19} /><span>{label}</span></button>
                      ))}
                    </div>
                  </PanelSurface>
                )}
                {viewsMenuOpen && (
                  <PanelSurface key="views" id="viewer-views" className="tools-sheet glass" label="Views" side="bottom" modal>
                    <div className="tool-heading">
                      <h2>Views</h2>
                      <button type="button" className="act" data-panel-focus onClick={() => setPanel('tools')} aria-label="Back to home tools"><IconPrev /></button>
                      <button type="button" className="act" onClick={closePanel} aria-label="Close views"><IconClose /></button>
                    </div>
                    <div className="tool-rows">
                      <button type="button" disabled={brochureBusy} onClick={() => startTour()}><IconPlay size={19} />Play guided tour</button>
                      <button type="button" onClick={() => { stepView(-1); closePanel() }}><IconPrev size={19} />Previous view</button>
                      <button type="button" onClick={() => { stepView(1); closePanel() }}><IconNext size={19} />Next view</button>
                    </div>
                    {(['orbit', 'walk'] as const).map((viewMode) => (
                      <section key={viewMode} className="view-list">
                        <h3>{viewMode === 'orbit' ? 'Exterior' : 'Interior'}</h3>
                        <ul>
                          {sceneViews.filter((view) => view.mode === viewMode).map((view) => (
                            <li key={view.id}><button type="button" data-view-mode={viewMode} aria-current={state.viewId === view.id ? 'true' : undefined}
                              onClick={() => { flyToView(view); closePanel() }}>{view.name}</button></li>
                          ))}
                          {viewMode === 'walk' && engineRef.current?.home?.rooms.filter((room) => room.area > 2.5 && !home.views.some((view) =>
                            view.mode === 'walk' && (view.id === room.id || view.name === room.name))).map((room) =>
                            <li key={wallRoomKey(room.level, room.id)}><button type="button" onClick={() => {
                              flyToRoom(room)
                              closePanel()
                            }}>{room.name}</button></li>)}
                        </ul>
                      </section>
                    ))}
                  </PanelSurface>
                )}
                {shareOpen && (
                  <PanelSurface key="share" id="share-panel" className="tools-sheet glass" label="Share and export" side="bottom" modal>
                    <div className="tool-heading">
                      <h2>Share and export</h2>
                      <button className="act" data-panel-focus onClick={closePanel} aria-label="Close share and export"><IconClose /></button>
                    </div>
                    <ShareLinks state={state} home={home} artifact={artifact} onToast={flash} />
                    <Suspense fallback={null}>
                      <ExportMenu home={designSpec?.id === home.id ? designSpec : home} finishes={state.finishes}
                        options={{ exterior: state.exterior, paint: state.wallPaint }} engine={ready ? engineRef.current : null} onToast={flash} />
                    </Suspense>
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
                      <Suspense fallback={null}><CreditsList /></Suspense>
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
              settings={studyByHome[home.id] ?? studySettings(engineRef.current)}
              onSettings={(settings) => setStudyByHome((previous) => ({ ...previous, [home.id]: settings }))}
              onMode={goMode} onBack={() => setSunOpen(false)} onClose={closePanel} />}
            {modalToolsOpen && <div className="tools-scrim" aria-hidden onPointerDown={closePanel} />}
          </div>

          <div ref={veil} className="scene-transition" aria-hidden="true" inert />
          {!hideUi && tour && (
            <section className="tour-card glass" aria-label="Guided tour" inert={chromeIdle}>
              <progress className="tour-progress" value={tour.index + 1} max={tour.count} aria-label="Tour stops" />
              <div className="tour-controls">
                <button ref={tourPause} aria-label={tour.paused ? 'Play' : 'Pause'} onClick={() => engineRef.current?.toggleTourPause()}>
                  {tour.paused ? <IconPlay size={17} /> : <IconPause size={17} />}
                </button>
                <button aria-label={tour.index + 1 === tour.count ? 'Finish' : 'Skip'} onClick={() => engineRef.current?.skipTour()}><IconSkip size={17} /></button>
                <span className="tour-title" aria-live="polite">{tour.title}</span>
                <button className="tour-close" onClick={() => engineRef.current?.stopTour()} aria-label="Exit guided tour"><IconClose size={18} /></button>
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
              onPick={(id) => { cancelSceneChange(); goHome(id, true) }} onClose={closePanel}
              onGallery={(trigger) => openPresentation('gallery', trigger)} />}
            {brochureBusy && <div key="brochure-progress" className="brochure-progress glass" role="status">{brochureStage}</div>}
            {showingPoster && <LoadingScene key={home.id} home={home} progress={progress} transitioning={handoffHome === home.id} instant={entry.embed} />}
            {landingHomeId && <Landing key="landing" home={featuredHomes.find(({ id }) => id === landingHomeId)!} homes={featuredHomes} entering={landingEntering}
              progress={showLandingProgress ? (ready ? { p: 1, label: 'Opening the scene' } : progress) : null}
              onDisplayed={displayLanding} onPointer={holdLanding} onSelect={selectLanding} onExplore={(id) => {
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
          {!hideUi && !chromeHidden && !presenting && !touring && !planLabels && toast && <div className="toast glass" role="status">{toast}</div>}
          {!hideUi && ready && !viewerCovered && engineRef.current?.gpu.software &&
            <div className="toast graphics-fallback glass" role="status">
              Software graphics are active. Enable hardware acceleration in your browser and restart it. If you have a discrete GPU, assign your browser to it in system graphics settings.
            </div>}
          {performanceOpen && ready && !viewerCovered && engineRef.current &&
            <PerformancePanel engine={engineRef.current} onClose={() => setPerformanceOpen(false)} />}
        </div>
    </MotionConfig>
  )
}

// ---------------------------------------------------------------------------------------------

/** Room names follow the camera without triggering a React render per frame. */
function PlanLabels({ engine, levelId, onRoom, idle }: {
  engine: Engine | null; idle: boolean; levelId: string; onRoom: (room: RoomInfo) => void
}) {
  const layer = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const home = engine?.home
  const rooms = useMemo(() => home?.rooms.filter((r) => r.level === levelId && r.area > 2.5) ?? [], [home, levelId])
  useEffect(() => {
    const overlay = layer.current
    if (!engine || !overlay) return
    const controls = overlay.parentElement
    const topBar = controls?.querySelector('.top')
    const dock = controls?.querySelector('.bottom')
    const labels = rooms.flatMap((room, i) => {
      const el = refs.current[i]
      return el ? [{ el, area: room.area, width: 0, height: 0, point: { x: room.center[0], y: room.floorY + 0.1, z: room.center[1] } }] : []
    }).sort((a, b) => b.area - a.area)
    function measure() {
      for (const label of labels) {
        label.width = label.el.offsetWidth
        label.height = label.el.offsetHeight
      }
    }
    const draw = () => {
      const { width, height, top } = overlay.getBoundingClientRect()
      const topLimit = (topBar?.getBoundingClientRect().bottom ?? top) - top + 4
      const bottomLimit = (dock?.getBoundingClientRect().top ?? top + height) - top - 4
      const placed: { left: number; right: number; top: number; bottom: number }[] = []
      for (const label of labels) {
        const { el, point } = label
        const v = engine.project(point)
        let visibility = 'hidden'
        if (v) {
          const x = (v.x * 0.5 + 0.5) * width, y = (-v.y * 0.5 + 0.5) * height
          const halfWidth = label.width / 2 + 3, halfHeight = label.height / 2 + 2
          const box = { left: x - halfWidth, right: x + halfWidth, top: y - halfHeight, bottom: y + halfHeight }
          const fits = box.left >= 0 && box.right <= width && box.top >= topLimit && box.bottom <= bottomLimit
          const overlaps = placed.some((p) => box.left < p.right && box.right > p.left && box.top < p.bottom && box.bottom > p.top)
          if (fits && !overlaps) {
            visibility = 'visible'
            placed.push(box)
            const transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
            if (el.style.transform !== transform) el.style.transform = transform
          }
        }
        if (el.style.visibility !== visibility) el.style.visibility = visibility
      }
    }
    measure()
    const resize = new ResizeObserver(() => { measure(); draw() })
    resize.observe(overlay)
    if (topBar) resize.observe(topBar)
    if (dock) resize.observe(dock)
    for (const { el } of labels) resize.observe(el)
    const stop = engine.observeSceneOverlay(draw)
    return () => { resize.disconnect(); stop() }
  }, [engine, rooms])
  return (
    <div className="plan-labels" ref={layer} inert={idle}>
      {rooms.map((room, i) => (
        <button type="button" key={room.id} className="plan-label glass" ref={(el) => { refs.current[i] = el }} onClick={() => onRoom(room)}>
          <b>{room.name}</b><span>{Math.round(room.area * 10.7639)} sq ft</span>
        </button>
      ))}
    </div>
  )
}
