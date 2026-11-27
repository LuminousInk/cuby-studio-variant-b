import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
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
import './styles.css'

const isTouch = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches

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
  const [state, setState] = useState<AppState>(initialState)
  const [panel, setPanel] = useState<Panel>(() => (location.hash || new URLSearchParams(location.search).get('view') ? null : 'intro'))
  const [editorModel, setEditorModel] = useState(false)
  const [mode, setMode] = useState<NavMode>('orbit')
  const [room, setRoom] = useState<string | null>(null)
  const [progress, setProgress] = useState({ p: 0, label: 'Loading' })
  const [toast, setToast] = useState<string | null>(null)
  const [hint, setHint] = useState(false)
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
  const golden = hourForSky('golden', home.site.sunElevation)
  const storageKey = `cuby.configuration.${home.id}`
  const shareCode = encodeState(state)
  const shareLink = new URL(location.href)
  shareLink.hash = shareCode

  useEffect(() => {
    try { setHasSaved(!!localStorage.getItem(storageKey)) }
    catch { setHasSaved(false) }
  }, [storageKey])

  // ---- engine lifecycle
  useEffect(() => {
    if (!canvasRef.current) return
    const q = new URLSearchParams(location.search)
    const engine = new Engine(canvasRef.current, { quality: q.get('q') })
    engine.events.onProgress = (p, label) => setProgress({ p, label })
    engine.events.onModeChange = (m) => setMode(m)
    engine.events.onRoomChange = (r) => setRoom(r)
    engine.events.onTourChange = (status, view) => {
      setTour(status)
      if (view) setState((s) => ({ ...s, viewId: view.id, hour: engine.hour }))
    }
    engine.events.onContextLost = (lost) => { setToast(lost ? 'Graphics paused by the device — restoring…' : null) }
    const resize = new ResizeObserver(() => {
      engine.renderPaused = engine.canvas.clientWidth === 0
      if (!engine.renderPaused) engine.resize()
    })
    resize.observe(engine.canvas)
    engineRef.current = engine
    ;(window as unknown as { engine: Engine }).engine = engine
    return () => { resize.disconnect(); engine.dispose(); engineRef.current = null }
  }, [])

  useEffect(() => { engineRef.current?.setLook(state.look) }, [state.look])

  // ---- load a home whenever the home changes
  const loadedHome = useRef<string | null>(null)
  useEffect(() => {
    const engine = engineRef.current
    if (!engine || loadedHome.current === state.homeId) return
    loadedHome.current = state.homeId
    setProgress({ p: 0.01, label: 'Loading' })
    const h = homeById(state.homeId)
    engine.loadHome(h, state.finishes, state.viewId ?? undefined, state.upgrades).then(async () => {
      await engine.setHour(state.hour)
      const cam = new URLSearchParams(location.search).get('cam')
      if (cam) {
        const v = cam.split(',').map(Number)
        engine.nav.jumpTo({ id: 'dbg', name: 'dbg', mode: (new URLSearchParams(location.search).get('mode') as 'orbit' | 'walk') ?? 'orbit', pos: [v[0], v[1], v[2]], target: [v[3], v[4], v[5]], fov: v[6] || 50 })
      }
      document.body.dataset.ready = '1'
    }).catch((e) => {
      // never leave the loading screen up: show whatever was built and say so
      console.error('loading failed', e)
      setProgress({ p: 1, label: 'Ready' })
      setToast('Part of this scene could not load')
      setTimeout(() => setToast(null), 4000)
      document.body.dataset.ready = '1'
    })
  }, [state.homeId]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- keep the share code in the address bar
  useEffect(() => {
    history.replaceState(null, '', location.pathname + location.search + '#' + shareCode)
  }, [shareCode])

  const flash = useCallback((msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2200) }, [])

  const goHome = useCallback((id: string) => {
    const h = homeById(id)
    document.body.dataset.ready = '0'
    setState((s) => ({ ...s, homeId: h.id, finishes: { ...h.finishes }, upgrades: {}, hour: hourForSky(h.site.sky, h.site.sunElevation), viewId: null }))
    setPanel(null)
  }, [])
  const step = (d: number) => goHome(HOMES[(index + d + HOMES.length) % HOMES.length].id)

  const setConfiguration = (finishes: Finishes, upgrades: Upgrades) => {
    engineRef.current?.setFinishes(finishes, upgrades)
    setState((s) => ({ ...s, finishes, upgrades }))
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
      if (view) engineRef.current?.flyTo(view)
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

  const goView = (v: ViewSpec) => { engineRef.current?.flyTo(v); setState((s) => ({ ...s, viewId: v.id })); if (v.mode === 'walk') showWalkHint() }
  const goMode = (m: NavMode) => { engineRef.current?.setMode(m); if (m === 'walk') showWalkHint() }
  const showWalkHint = () => { setHint(true); setTimeout(() => setHint(false), 4200) }

  const startTour = () => {
    pendingHour.current = null
    if (!engineRef.current?.startTour()) { flash('A tour is unavailable for this layout'); return }
    setPanel(null)
    setTimeOpen(false)
    setHint(false)
  }

  useEffect(() => {
    if (!touring) return
    tourPause.current?.focus()
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') engineRef.current?.stopTour() }
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('keydown', close)
      tourLaunch.current?.focus()
    }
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
    setPanel(null)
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
    <div className={`app mode-${mode} ${panel === 'edit' && ready ? `mode-edit ${editorModel ? 'edit-model' : 'edit-plan'}` : ''} ${isTouch ? 'touch' : 'mouse'}${touring ? ' touring' : ''}`}
      data-configuring={panel === 'design' ? '' : undefined}
      data-ui={new URLSearchParams(location.search).get('ui') === '0' ? 'hidden' : undefined}>
      <canvas ref={canvasRef} className="stage" />

      {/* ---------------- top bar ---------------- */}
      <header className="top">
        <button className="brand glass" onClick={() => setPanel(panel === 'homes' ? null : 'homes')} aria-label="All homes">
          <CubyMark size={20} />
          <span className="brand-word">CUBY</span>
          <span className="brand-sep" />
          <span className="brand-sub">Homes</span>
        </button>
        <div className="switcher glass" role="group" aria-label="Switch home plan">
          <button className="sw-arrow" onClick={() => step(-1)} aria-label="Previous home"><IconPrev /></button>
          <button className="sw-name" onClick={() => setPanel(panel === 'homes' ? null : 'homes')}>
            <span className="sw-count">{String(index + 1).padStart(2, '0')} / {String(HOMES.length).padStart(2, '0')}</span>
            <span className="sw-title">{home.name}</span>
          </button>
          <button className="sw-arrow" onClick={() => step(1)} aria-label="Next home"><IconNext /></button>
        </div>
        <div className="actions">
          <button className="act glass" onClick={() => setPanel(panel === 'info' ? null : 'info')} aria-label="About this home"><IconInfo /></button>
          <button className="act glass time-btn" onClick={() => setTimeOpen((o) => !o)} aria-label="Time of day">
            {state.hour < 6 || state.hour > 20.75 ? <IconMoon /> : <IconSun />}
          </button>
          <button className="act glass" onClick={() => setPanel(panel === 'photo' ? null : 'photo')} aria-label="Ray-traced photo"><IconCamera /></button>
          <button className="act glass edit-btn" onClick={() => { setEditorModel(false); setPanel(panel === 'edit' ? null : 'edit') }} aria-label="Edit"><IconEdit /></button>
          <button className="act glass brochure-btn" onClick={brochure} disabled={brochureBusy} aria-label="Download the brochure" aria-busy={brochureBusy}><IconBrochure /></button>
          <button className="act glass" onClick={share} aria-label="Share"><IconShare /></button>
        </div>
      </header>

      {/* ---------------- facts card ---------------- */}
      <section className={`card glass ${panel === 'info' ? 'open' : ''}`} aria-label="Home details">
        <div className="card-kicker">{home.collection} · {home.tagline}</div>
        <h1 className="card-title">{home.name}</h1>
        <div className="facts">
          <span><b>{home.facts.beds}</b> bed</span>
          <span><b>{home.facts.baths}</b> bath</span>
          <span><b>{home.facts.sqft.toLocaleString()}</b> sf</span>
          <span><b>{home.facts.width}</b>×<b>{home.facts.depth}</b></span>
        </div>
        {panel === 'info' && (
          <div className="card-more">
            <p>{home.description}</p>
            <ul>{(home.facts.extra ?? []).map((e) => <li key={e}>{e}</li>)}</ul>
            <button className="link" onClick={() => { goMode('plan'); setPanel(null) }}>See the floor plan →</button>
          </div>
        )}
      </section>

      {/* ---------------- bottom: modes + views ---------------- */}
      <nav className="bottom">
        <div className="views" aria-label="Viewpoints">
          {(mode === 'walk' ? interiorViews : exteriorViews).concat(mode === 'walk' ? exteriorViews.slice(0, 1) : interiorViews.slice(0, 2)).map((v) => (
            <button key={v.id} className={`chip glass ${state.viewId === v.id ? 'on' : ''}`} onClick={() => goView(v)}>
              {v.mode === 'walk' ? <IconWalk size={14} /> : <IconExterior size={14} />}<span>{v.name}</span>
            </button>
          ))}
        </div>
        <div className="dock glass">
          <div className="modes" role="tablist">
            {([['orbit', 'Exterior', IconExterior], ['walk', 'Walk in', IconWalk], ['plan', 'Plan', IconPlan]] as const).map(([m, label, Ico]) => (
              <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => goMode(m)}>
                <Ico size={18} /><span>{label}</span>
              </button>
            ))}
          </div>
          <span className="dock-sep" />
          <button className={`design-btn ${panel === 'design' ? 'on' : ''}`} disabled={!ready || brochureBusy} aria-expanded={panel === 'design'} onClick={() => setPanel(panel === 'design' ? null : 'design')}>
            <IconDesign size={18} /><span>Design</span>
          </button>
          <button ref={tourLaunch} className="tour-launch" onClick={startTour} aria-label="Play guided tour"
            disabled={!ready || panel === 'edit' || panel === 'photo' || brochureBusy}>
            <IconPlay size={16} /><span>Tour</span>
          </button>
        </div>
      </nav>

      {tour && (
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

      {/* ---------------- walk HUD ---------------- */}
      {!touring && mode === 'walk' && room && <div className="room-label">{room}</div>}
      {!touring && mode === 'walk' && isTouch && <Joystick onChange={(x, y) => { if (engineRef.current) engineRef.current.nav.joy = { x, y } }} />}
      {hint && (
        <div className="hint glass" onClick={() => setHint(false)}>
          {isTouch ? <><b>Drag</b> to look around · <b>Tap</b> the floor to walk · <b>Stick</b> to move</> : <><b>Drag</b> to look · <b>Click</b> the floor to walk · <b>WASD</b> to move</>}
        </div>
      )}
      {mode === 'plan' && <PlanLabels engine={engineRef.current} />}

      {panel === 'design' && (
        <DesignDrawer key={home.id} home={home} state={state} golden={golden} ready={ready} shareLink={shareLink.href}
          hasSaved={hasSaved} onSave={saveConfiguration} onLoad={restoreConfiguration} onShare={copyConfigurationLink}
          onChange={setConfiguration} onHour={setHour} onLook={setLook} onClose={() => setPanel(null)}
          onCompare={async () => {
            const engine = engineRef.current
            if (!engine || engine.spec?.id !== home.id) throw new Error('Scene unavailable')
            return engine.captureComparison(home.finishes)
          }} />
      )}

      {/* ---------------- collection (parts.tsx) ---------------- */}
      {(panel === 'homes' || panel === 'intro') && (
        <Collection current={home.id} intro={panel === 'intro'} onPick={(id) => (id === home.id ? setPanel(null) : goHome(id))}
          onClose={() => setPanel(null)} onTour={ready ? startTour : undefined} />
      )}

      {/* ---------------- heavy panels, loaded on demand ---------------- */}
      <Suspense fallback={panel === 'edit' && ready ? <aside className="editor glass" role="status"><div className="drawer-head">Opening floor plan…</div></aside> : null}>
        {panel === 'photo' && engineRef.current && <PhotoPanel engine={engineRef.current} home={home} onClose={() => setPanel(null)} onToast={flash} />}
        {panel === 'edit' && ready && engineRef.current && <EditorPanel engine={engineRef.current} home={HOMES[index] ?? home} showModel={editorModel} onToggleView={() => setEditorModel((v) => !v)} onClose={() => setPanel(null)} onToast={flash} />}
      </Suspense>

      {/* ---------------- time-of-day card ---------------- */}
      {timeOpen && (
        <>
          <div className="scrim" onPointerDown={() => setTimeOpen(false)} />
          <div className="timecard glass" role="dialog" aria-label="Time of day">
            <TimeControl hour={state.hour} golden={golden} onHour={setHour} />
          </div>
        </>
      )}

      {/* ---------------- loading ---------------- */}
      <div className={`loading ${ready ? 'done' : ''}`} aria-hidden={ready}>
        <div className="loading-name">{home.name}</div>
        <div className="loading-bar"><i style={{ width: `${Math.round(progress.p * 100)}%` }} /></div>
        <div className="loading-label">{progress.label}</div>
      </div>
      {toast && <div className="toast glass">{toast}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------

/** room names floating over the cut-away plan.
 *  Positions/names are updated imperatively from the rAF loop — React state is never set per frame. */
function PlanLabels({ engine }: { engine: Engine | null }) {
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const count = engine?.home?.rooms.filter((r) => r.area > 2.5).length ?? 0
  useEffect(() => {
    if (!engine) return
    let raf = 0
    const tick = (): void => {
      raf = requestAnimationFrame(tick)
      const home = engine.home
      if (!home) return
      const w = engine.canvas.clientWidth, h = engine.canvas.clientHeight
      const rooms = home.rooms.filter((r) => r.area > 2.5)
      for (let i = 0; i < refs.current.length; i++) {
        const el = refs.current[i]
        if (!el) continue
        const r = rooms[i]
        if (!r) { el.style.display = 'none'; continue }
        const v = engine.project({ x: r.center[0], y: r.floorY + 0.1, z: r.center[1] })
        if (!v) { el.style.display = 'none'; continue }
        el.style.display = ''
        el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`
        const b = el.firstElementChild, s = el.lastElementChild
        if (b) b.textContent = r.name
        if (s) s.textContent = `${Math.round(r.area * 10.7639)} sf`
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [engine])
  return (
    <div className="plan-labels">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="plan-label" ref={(el) => { refs.current[i] = el }}>
          <b /><span />
        </div>
      ))}
    </div>
  )
}
