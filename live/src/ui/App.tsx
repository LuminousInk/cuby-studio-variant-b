import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { Engine } from '../engine/Engine'
import type { NavMode } from '../nav/Navigator'
import type { TourStatus } from '../nav/TourPlayer'
import type { Upgrades } from '../model/configuration'
import type { Finishes, ViewSpec } from '../model/spec'
import { HOMES, homeById } from '../model/homes'
import { decodeState, encodeState, type AppState, type Panel } from './state'
import { hourForSky } from '../engine/sky'
import type { Look } from '../engine/looks'
import {
  CubyMark, IconBrochure, IconCamera, IconClose, IconDesign, IconEdit, IconExterior, IconInfo, IconMoon, IconNext, IconPause,
  IconPlan, IconPlay, IconPrev, IconShare, IconSkip, IconSun, IconWalk,
} from './icons'
import { Joystick } from './Joystick'
import { framed } from './save'
import { Collection, TimeControl } from './parts'
import { DesignDrawer } from './DesignDrawer'
import { GestureHints, useGestureHints } from './GestureHints'
import { LoadingScene } from './LoadingScene'
import { fade, handoffMs, PanelSurface, Selection, spring } from './motion'
import './styles.css'

const isTouch = matchMedia('(pointer: coarse)').matches
const hideUi = new URLSearchParams(location.search).get('ui') === '0'
const modes = [['orbit', 'Exterior', IconExterior], ['walk', 'Walk in', IconWalk], ['plan', 'Plan', IconPlan]] as const

// the heavy panels stream in on demand so their code (PlanCanvas, fflate) stays out of the first bundle
const EditorPanel = lazy(() => import('../editor/EditorPanel').then((m) => ({ default: m.EditorPanel })))
const PhotoPanel = lazy(() => import('./PhotoPanel').then((m) => ({ default: m.PhotoPanel })))

function initialState(): AppState {
  const fromHash = decodeState(location.hash, HOMES)
  if (fromHash) return fromHash
  const q = new URLSearchParams(location.search)
  const h = homeById(q.get('home') ?? HOMES[0].id)
  return { homeId: h.id, finishes: { ...h.finishes }, upgrades: {}, hour: hourForSky(h.site.sky, h.site.sunElevation), look: 'Natural', viewId: q.get('view') }
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const brandRef = useRef<HTMLButtonElement>(null)
  const viewStrip = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const reduced = useReducedMotion()
  const { used: gestures, markUsed } = useGestureHints()
  const [state, setState] = useState<AppState>(initialState)
  const [panel, setPanel] = useState<Panel>(() => (location.hash || new URLSearchParams(location.search).get('view') ? null : 'intro'))
  const [editorModel, setEditorModel] = useState(false)
  const [mode, setMode] = useState<NavMode>('orbit')
  const [requestedMode, setRequestedMode] = useState<NavMode | null>(null)
  const [handoffHome, setHandoffHome] = useState<string | null>(null)
  const [room, setRoom] = useState<string | null>(null)
  const [progress, setProgress] = useState({ p: 0, label: 'Preparing scene' })
  const [toast, setToast] = useState<string | null>(null)
  const [timeOpen, setTimeOpen] = useState(false)
  const [brochureBusy, setBrochureBusy] = useState(false)
  const [hasSaved, setHasSaved] = useState(false)
  const [tour, setTour] = useState<TourStatus | null>(null)
  const tourPause = useRef<HTMLButtonElement>(null)
  const tourLaunch = useRef<HTMLButtonElement>(null)
  const touring = tour !== null
  const home = homeById(state.homeId)
  const index = HOMES.findIndex((h) => h.id === home.id)
  const ready = progress.p >= 1
  const collectionOpen = !hideUi && (panel === 'homes' || panel === 'intro')
  const showingPoster = !collectionOpen && (!ready || handoffHome === home.id)
  const selectedMode = requestedMode ?? mode
  const selectedView = home.views.find((v) => v.mode === selectedMode && v.id === state.viewId)
    ?? home.views.find((v) => v.mode === selectedMode)
  const canvasCovered = useRef(false)
  const golden = hourForSky('golden', home.site.sunElevation)
  const storageKey = `cuby.configuration.${home.id}`
  const shareCode = encodeState(state)
  const shareLink = new URL(location.href)
  shareLink.hash = shareCode

  useEffect(() => {
    try { setHasSaved(!!localStorage.getItem(storageKey)) }
    catch { setHasSaved(false) }
  }, [storageKey])

  useLayoutEffect(() => {
    const strip = viewStrip.current
    const active = strip?.querySelector('.chip[aria-pressed="true"]')
    if (!strip || !active || strip.clientWidth === 0) return
    const visible = strip.getBoundingClientRect()
    const chip = active.getBoundingClientRect()
    strip.scrollLeft += Math.min(0, chip.left - visible.left) + Math.max(0, chip.right - visible.right)
  }, [home.id, mode, selectedView?.id])

  useLayoutEffect(() => {
    canvasCovered.current = collectionOpen && ready
    const engine = engineRef.current
    if (engine) engine.renderPaused = canvasCovered.current || engine.canvas.clientWidth === 0
  }, [collectionOpen, ready])

  // ---- engine lifecycle
  useEffect(() => {
    if (!canvasRef.current) return
    const q = new URLSearchParams(location.search)
    const engine = new Engine(canvasRef.current, { quality: q.get('q') })
    engine.events.onModeChange = (m) => { setMode(m); setRequestedMode(null) }
    engine.nav.onGesture = markUsed
    engine.events.onRoomChange = (r) => setRoom(r)
    engine.events.onTourChange = (status, view) => {
      setTour(status)
      if (view) setState((s) => ({ ...s, viewId: view.id, hour: engine.hour }))
    }
    engine.events.onContextLost = (lost) => { setToast(lost ? 'Graphics paused by the device — restoring…' : null) }
    const resize = new ResizeObserver(() => {
      engine.renderPaused = canvasCovered.current || engine.canvas.clientWidth === 0
      if (!engine.renderPaused) engine.resize()
    })
    resize.observe(engine.canvas)
    engineRef.current = engine
    ;(window as unknown as { engine: Engine }).engine = engine
    return () => { resize.disconnect(); engine.dispose(); engineRef.current = null }
  }, [markUsed])

  useEffect(() => { engineRef.current?.setLook(state.look) }, [state.look])

  // Hold the poster until the updated lighting and camera have reached the canvas.
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    let current = true
    let frame = 0
    const afterPaint = (callback: () => void) => {
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(callback) })
    }
    const finish = () => {
      if (!current) return
      document.body.dataset.ready = '1'
      setProgress({ p: 1, label: 'Ready' })
    }

    afterPaint(() => {
      engine.events.onProgress = (p, label) => {
        if (current && p < 1) setProgress({ p, label })
      }
      engine.loadHome(homeById(state.homeId), state.finishes, state.viewId ?? undefined, state.upgrades).then(() => {
        if (!current) return
        engine.setHour(state.hour)
        const q = new URLSearchParams(location.search)
        const cam = q.get('cam')
        if (cam) {
          const v = cam.split(',').map(Number)
          engine.nav.jumpTo({ id: 'dbg', name: 'dbg', mode: (q.get('mode') as 'orbit' | 'walk') ?? 'orbit', pos: [v[0], v[1], v[2]], target: [v[3], v[4], v[5]], fov: v[6] || 50 })
        }
        afterPaint(finish)
      }).catch((e) => {
        if (!current) return
        console.error('loading failed', e)
        setToast('Part of this scene could not load')
        setTimeout(() => setToast(null), 4000)
        finish()
      })
    })
    return () => { current = false; cancelAnimationFrame(frame) }
  }, [state.homeId]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- keep the share code in the address bar
  useEffect(() => {
    history.replaceState(null, '', location.pathname + location.search + '#' + shareCode)
  }, [shareCode])

  const flash = useCallback((msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2200) }, [])

  const closePanel = useCallback(() => {
    if (collectionOpen && !opener.current) opener.current = brandRef.current
    setPanel(null)
    setTimeOpen(false)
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
    setTimeOpen(false)
    setPanel(next)
  }

  const toggleTime = (trigger: HTMLElement) => {
    if (timeOpen) { closePanel(); return }
    opener.current = trigger
    setPanel(null)
    setTimeOpen(true)
  }

  useLayoutEffect(() => {
    if (panel || timeOpen || showingPoster || touring) return
    opener.current?.focus({ preventScroll: true })
    opener.current = null
  }, [panel, timeOpen, showingPoster, touring])

  useEffect(() => {
    if (!handoffHome) return
    const timer = setTimeout(() => setHandoffHome(null), handoffMs)
    return () => clearTimeout(timer)
  }, [handoffHome])

  const goHome = (id: string, fromCollection = false) => {
    const h = homeById(id)
    if (fromCollection && !reduced) setHandoffHome(h.id)
    if (h.id !== home.id) {
      document.body.dataset.ready = '0'
      setRequestedMode(null)
      setProgress({ p: 0, label: 'Preparing scene' })
      setState((s) => ({ ...s, homeId: h.id, finishes: { ...h.finishes }, upgrades: {}, hour: hourForSky(h.site.sky, h.site.sunElevation), viewId: null }))
    }
    closePanel()
  }
  const step = (d: number, trigger: HTMLButtonElement) => {
    opener.current = trigger
    goHome(HOMES[(index + d + HOMES.length) % HOMES.length].id)
  }

  const setConfiguration = (finishes: Finishes, upgrades: Upgrades) => {
    engineRef.current?.setFinishes(finishes, upgrades)
    setState((s) => ({ ...s, finishes, upgrades }))
  }

  const flyToView = (view: ViewSpec) => {
    const engine = engineRef.current
    engine?.flyTo(view)
    setRequestedMode(engine?.nav.mode === view.mode ? null : view.mode)
  }

  function saveConfiguration(): boolean {
    try {
      localStorage.setItem(storageKey, shareCode)
      setHasSaved(true)
      return true
    } catch { return false }
  }

  function restoreConfiguration(): boolean {
    try {
      const saved = decodeState(localStorage.getItem(storageKey) ?? '', HOMES)
      if (!saved || saved.homeId !== home.id) return false
      engineRef.current?.setFinishes(saved.finishes, saved.upgrades)
      void engineRef.current?.setHour(saved.hour)
      const view = home.views.find(({ id }) => id === saved.viewId)
      if (view) flyToView(view)
      setState(saved)
      return true
    } catch { return false }
  }

  const setLook = (look: Look) => setState((s) => ({ ...s, look }))

  // ---- time of day: engine.setHour is safe on every input; React state commits only when the drag ends.
  // While dragging, at most one engine call per animation frame; no React state is set from the rAF callback.
  const pendingHour = useRef<number | null>(null)
  const hourRaf = useRef(0)
  const setHour = useCallback((hour: number, commit: boolean) => {
    const engine = engineRef.current
    if (commit) {
      pendingHour.current = null
      setState((s) => ({ ...s, hour }))
      if (engine) void engine.setHour(hour)
      return
    }
    if (!engine) return
    pendingHour.current = hour
    if (hourRaf.current) return
    hourRaf.current = requestAnimationFrame(() => {
      hourRaf.current = 0
      const h = pendingHour.current
      pendingHour.current = null
      if (h !== null) void engine.setHour(h)
    })
  }, [])

  const goView = (v: ViewSpec) => {
    flyToView(v)
    setState((s) => ({ ...s, viewId: v.id }))
  }

  const goMode = (m: NavMode) => {
    if (m === selectedMode) return
    const engine = engineRef.current
    engine?.setMode(m)
    setRequestedMode(engine?.nav.mode === m ? null : m)
    const first = home.views.find((v) => v.mode === m)
    if (first) setState((s) => ({ ...s, viewId: first.id }))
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

  const startTour = () => {
    pendingHour.current = null
    if (!engineRef.current?.startTour()) { flash('A tour is unavailable for this layout'); return }
    opener.current = tourLaunch.current
    setRequestedMode(null)
    closePanel()
  }

  useEffect(() => {
    if (!touring) return
    tourPause.current?.focus({ preventScroll: true })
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

  const share = async () => {
    // The artifact viewer's Share action carries the design hash.
    if (framed) { flash('Use Share › Copy link to send this configuration'); return }
    flash(await copyConfigurationLink() ? 'Configuration link copied' : 'Copy the address bar to share this configuration')
  }

  const brochure = async () => {
    const engine = engineRef.current
    if (!engine || brochureBusy) return
    closePanel()
    engine.stopPhoto()
    setBrochureBusy(true)
    try {
      const { exportBrochure } = await import('./brochure')
      const msg = await exportBrochure(engine, home, state.finishes)
      flash(msg)
    } catch (e) {
      console.error('brochure failed', e)
      flash('Could not prepare the brochure')
    } finally {
      setBrochureBusy(false)
    }
  }

  const exteriorViews = home.views.filter((v) => v.mode !== 'walk')
  const interiorViews = home.views.filter((v) => v.mode === 'walk')

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div className={`app mode-${mode} ${panel === 'edit' && ready ? `mode-edit ${editorModel ? 'edit-model' : 'edit-plan'}` : ''} ${isTouch ? 'touch' : 'mouse'}${touring ? ' touring' : ''}`}
          data-configuring={panel === 'design' ? '' : undefined}
          data-ui={hideUi ? 'hidden' : undefined} data-sheet={panel === 'design' || panel === 'photo' ? 'open' : undefined}>
          <div className="viewer-ui" inert={collectionOpen || showingPoster || touring} onKeyDown={(event) => {
            if (event.key === 'Escape' && (panel || timeOpen)) {
              event.preventDefault()
              closePanel()
            }
          }}>
            <canvas ref={canvasRef} className="stage" />

            {/* ---------------- top bar ---------------- */}
            <header className="top">
              <button ref={brandRef} className="brand glass" onClick={(e) => togglePanel('homes', e.currentTarget)} aria-label="All homes" aria-haspopup="dialog">
                <CubyMark size={20} />
                <span className="brand-word">CUBY</span>
              </button>
              <div className="switcher glass" role="group" aria-label="Switch home plan">
                <button className="sw-arrow" onClick={(e) => step(-1, e.currentTarget)} aria-label="Previous home"><IconPrev /></button>
                <button className="sw-name" onClick={(e) => togglePanel('homes', e.currentTarget)} aria-haspopup="dialog">
                  <span className="sw-count">{String(index + 1).padStart(2, '0')} / {String(HOMES.length).padStart(2, '0')}</span>
                  <span className="sw-title">{home.name}</span>
                </button>
                <button className="sw-arrow" onClick={(e) => step(1, e.currentTarget)} aria-label="Next home"><IconNext /></button>
              </div>
              <div className="actions glass" role="group" aria-label="Home tools">
                <button className="act" onClick={(e) => togglePanel('info', e.currentTarget)} aria-expanded={panel === 'info'} aria-controls="home-details" aria-label="About this home"><IconInfo /></button>
                <button className="act time-btn" onClick={(e) => toggleTime(e.currentTarget)} aria-expanded={timeOpen} aria-haspopup="dialog" aria-label="Time of day">
                  {state.hour < 6 || state.hour > 20.75 ? <IconMoon /> : <IconSun />}
                </button>
                <button className="act photo-btn" disabled={!ready || brochureBusy} onClick={(e) => togglePanel('photo', e.currentTarget)} aria-expanded={panel === 'photo'} aria-haspopup="dialog" aria-label="Ray-traced photo"><IconCamera /></button>
                <button className="act edit-btn" onClick={(e) => { setEditorModel(false); togglePanel('edit', e.currentTarget) }} aria-expanded={panel === 'edit'} aria-haspopup="dialog" aria-label="Edit"><IconEdit /></button>
                <button className="act brochure-btn" onClick={brochure} disabled={brochureBusy} aria-label="Download the brochure" aria-busy={brochureBusy}><IconBrochure /></button>
                <button className="act" onClick={share} aria-label="Share"><IconShare /></button>
              </div>
            </header>

            <AnimatePresence>
              {panel === 'info' && (
                <motion.section key="details" id="home-details" className="card glass" aria-label="Home details"
                  initial={reduced ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reduced ? 0 : -8, transition: reduced ? { duration: 0 } : fade }}
                  transition={spring}>
                  <div className="card-kicker">{home.collection} · {home.tagline}</div>
                  <h1 className="card-title">{home.name}</h1>
                  <div className="facts">
                    <span><b>{home.facts.beds}</b> bed</span>
                    <span><b>{home.facts.baths}</b> bath</span>
                    <span><b>{home.facts.sqft.toLocaleString()}</b> sq ft</span>
                    <span><b>{home.facts.width}</b>×<b>{home.facts.depth}</b></span>
                  </div>
                  <div className="card-more">
                    <p>{home.description}</p>
                    <ul>{(home.facts.extra ?? []).map((e) => <li key={e}>{e}</li>)}</ul>
                    <button className="link" onClick={() => { goMode('plan'); closePanel() }}>See the floor plan →</button>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {/* ---------------- bottom: modes + views ---------------- */}
            <nav className="bottom" aria-label="Scene controls">
              <motion.div ref={viewStrip} className="views glass" layoutScroll role="group" aria-label="Viewpoints">
                {(selectedMode === 'walk' ? interiorViews : exteriorViews).concat(selectedMode === 'walk' ? exteriorViews.slice(0, 1) : interiorViews.slice(0, 2)).map((v, i) => (
                  <motion.button key={v.id} className="chip" aria-pressed={selectedView?.id === v.id} onClick={() => goView(v)}
                    initial={reduced ? false : { opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }} transition={{ ...fade, delay: reduced ? 0 : i * 0.028 }}>
                    {selectedView?.id === v.id && <Selection id="view-selection" />}
                    <span>{v.name}</span>
                  </motion.button>
                ))}
              </motion.div>
              <div className="dock glass">
                <div className="modes" role="radiogroup" aria-label="Navigation mode" onKeyDown={onModeKey}>
                  {modes.map(([m, label, Ico]) => (
                    <button key={m} role="radio" aria-checked={selectedMode === m} tabIndex={selectedMode === m ? 0 : -1} onClick={() => goMode(m)}>
                      {selectedMode === m && <Selection id="mode-selection" />}
                      <Ico size={18} /><span>{label}</span>
                    </button>
                  ))}
                </div>
                <span className="dock-sep" />
                <button className="design-btn" disabled={!ready || brochureBusy} aria-expanded={panel === 'design'} aria-haspopup="dialog" onClick={(e) => togglePanel('design', e.currentTarget)}>
                  <IconDesign size={18} /><span>Design</span>
                </button>
                <button ref={tourLaunch} className="tour-launch" onClick={startTour} aria-label="Play guided tour"
                  disabled={!ready || panel === 'edit' || panel === 'photo' || brochureBusy}>
                  <IconPlay size={16} /><span>Tour</span>
                </button>
              </div>
            </nav>

            {/* ---------------- walk HUD ---------------- */}
            {!touring && mode === 'walk' && room && <div className="room-label">{room}</div>}
            {!touring && mode === 'walk' && isTouch && <Joystick onChange={(x, y) => { if (engineRef.current) engineRef.current.nav.joy = { x, y } }} />}
            <GestureHints mode={mode} touch={isTouch} visible={ready && !panel && !timeOpen && !touring} used={gestures} />
            {!touring && mode === 'plan' && <PlanLabels engine={engineRef.current} />}

            <Suspense fallback={panel === 'edit' && ready ? <aside className="editor glass" role="status"><div className="drawer-head">Opening floor plan…</div></aside> : null}>
              <AnimatePresence>
                {panel === 'design' && (
                  <DesignDrawer key={`design-${home.id}`} home={home} state={state} golden={golden} ready={ready} shareLink={shareLink.href}
                    hasSaved={hasSaved} onSave={saveConfiguration} onLoad={restoreConfiguration} onShare={copyConfigurationLink}
                    onChange={setConfiguration} onHour={setHour} onLook={setLook} onClose={closePanel}
                    onCompare={async () => {
                      const engine = engineRef.current
                      if (!engine || engine.spec?.id !== home.id) throw new Error('Scene unavailable')
                      return engine.captureComparison(home.finishes)
                    }} />
                )}
                {panel === 'photo' && ready && engineRef.current && <PhotoPanel key={`photo-${home.id}`} engine={engineRef.current} home={home} onClose={closePanel} onToast={flash} />}
                {panel === 'edit' && ready && engineRef.current && <EditorPanel key="edit" engine={engineRef.current} home={HOMES[index] ?? home} showModel={editorModel} onToggleView={() => setEditorModel((v) => !v)} onClose={closePanel} onToast={flash} />}
                {timeOpen && (
                  <PanelSurface key="time" id="time-panel" className="timecard glass" label="Time of day" side="bottom">
                    <TimeControl hour={state.hour} golden={golden} onHour={setHour} />
                  </PanelSurface>
                )}
              </AnimatePresence>
            </Suspense>
            {timeOpen && <div className="scrim" aria-hidden onPointerDown={closePanel} />}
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

          <AnimatePresence>
            {collectionOpen && <Collection key="collection" current={home.id} intro={panel === 'intro'}
              onPick={(id) => goHome(id, true)} onClose={closePanel} onTour={ready ? startTour : undefined} />}
            {showingPoster && <LoadingScene key={home.id} home={home} progress={progress} transitioning={handoffHome === home.id} />}
          </AnimatePresence>
          {!hideUi && toast && <div className="toast glass" role="status">{toast}</div>}
        </div>
      </LayoutGroup>
    </MotionConfig>
  )
}

// ---------------------------------------------------------------------------------------------

/** room names floating over the cut-away plan.
 *  Positions/names are updated imperatively from the rAF loop — React state is never set per frame. */
function PlanLabels({ engine }: { engine: Engine | null }) {
  const layer = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const count = engine?.home?.rooms.filter((r) => r.area > 2.5).length ?? 0
  useEffect(() => {
    if (!engine) return
    let raf = 0
    const tick = (): void => {
      raf = requestAnimationFrame(tick)
      const home = engine.home
      const overlay = layer.current
      if (!home || !overlay) return
      const { width, height, top } = overlay.getBoundingClientRect()
      const controls = overlay.parentElement
      const topBar = controls?.querySelector('.top')?.getBoundingClientRect()
      const dock = controls?.querySelector('.bottom')?.getBoundingClientRect()
      const topLimit = (topBar?.bottom ?? top) - top + 4
      const bottomLimit = (dock?.top ?? top + height) - top - 4
      const rooms = home.rooms.filter((r) => r.area > 2.5)
      const candidates = []
      for (let i = 0; i < refs.current.length; i++) {
        const el = refs.current[i]
        if (!el) continue
        const r = rooms[i]
        const v = r && engine.project({ x: r.center[0], y: r.floorY + 0.1, z: r.center[1] })
        if (!v) { el.style.visibility = 'hidden'; continue }
        const area = `${Math.round(r.area * 10.7639)} sf`
        const b = el.firstElementChild, s = el.lastElementChild
        if (b && b.textContent !== r.name) b.textContent = r.name
        if (s && s.textContent !== area) s.textContent = area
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
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [engine])
  return (
    <div className="plan-labels" ref={layer}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="plan-label" ref={(el) => { refs.current[i] = el }}>
          <b /><span />
        </div>
      ))}
    </div>
  )
}
