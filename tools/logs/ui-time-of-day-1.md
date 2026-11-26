# ui-time-of-day iter 1 (opencode-go/glm-5.3)

usage: {"input_tokens":32243,"output_tokens":47001,"cache_read_input_tokens":0,"cache_creation_input_tokens":0,"cost":0,"opencode":{"billing_source":"go","list_cost":0.2519446,"allowance":0.07558338,"tokens":{"input":32243,"output":47001,"reasoning":30513,"cache_read":0,"cache_write_5m":0,"cache_write_1h":0}}}

## response

=== FILE: src/ui/App.tsx ===
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Engine } from '../engine/Engine'
import type { NavMode } from '../nav/Navigator'
import type { Finishes, ViewSpec } from '../model/spec'
import { HOMES, homeById } from '../model/homes'
import { decodeState, encodeState, hourForSky, type AppState, type Panel } from './state'
import {
  CubyMark, IconCamera, IconDesign, IconEdit, IconExterior, IconInfo, IconMoon, IconNext, IconPlan, IconPrev, IconShare, IconSun, IconWalk,
} from './icons'
import { Joystick } from './Joystick'
import { framed } from './save'
import { Collection, DesignDrawer, TimeControl } from './parts'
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
  return { homeId: h.id, finishes: { ...h.finishes }, hour: hourForSky(h.site.sky), viewId: q.get('view') }
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const [state, setState] = useState<AppState>(initialState)
  const [panel, setPanel] = useState<Panel>(() => (location.hash || new URLSearchParams(location.search).get('view') ? null : 'intro'))
  const [mode, setMode] = useState<NavMode>('orbit')
  const [room, setRoom] = useState<string | null>(null)
  const [progress, setProgress] = useState({ p: 0, label: 'Loading' })
  const [toast, setToast] = useState<string | null>(null)
  const [hint, setHint] = useState(false)
  const [timeOpen, setTimeOpen] = useState(false)
  const home = homeById(state.homeId)
  const index = HOMES.findIndex((h) => h.id === home.id)
  const ready = progress.p >= 1
  const golden = engineRef.current?.presetHour('golden') ?? 19.7

  // ---- engine lifecycle
  useEffect(() => {
    if (!canvasRef.current) return
    const q = new URLSearchParams(location.search)
    const engine = new Engine(canvasRef.current, { quality: q.get('q') })
    engine.events.onProgress = (p, label) => setProgress({ p, label })
    engine.events.onModeChange = (m) => setMode(m)
    engine.events.onRoomChange = (r) => setRoom(r)
    engineRef.current = engine
    ;(window as unknown as { engine: Engine }).engine = engine
    return () => { engine.dispose(); engineRef.current = null }
  }, [])

  // ---- load a home whenever the home changes
  const loadedHome = useRef<string | null>(null)
  useEffect(() => {
    const engine = engineRef.current
    if (!engine || loadedHome.current === state.homeId) return
    loadedHome.current = state.homeId
    setProgress({ p: 0.01, label: 'Loading' })
    const h = homeById(state.homeId)
    engine.loadHome(h, state.finishes, state.viewId ?? undefined).then(async () => {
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
    const code = encodeState(state)
    history.replaceState(null, '', location.pathname + location.search + '#' + code)
  }, [state])

  const flash = useCallback((msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2200) }, [])

  const goHome = useCallback((id: string) => {
    const h = homeById(id)
    document.body.dataset.ready = '0'
    setState({ homeId: h.id, finishes: { ...h.finishes }, hour: hourForSky(h.site.sky), viewId: null })
    setPanel(null)
  }, [])
  const step = (d: number) => goHome(HOMES[(index + d + HOMES.length) % HOMES.length].id)

  const setFinish = (k: keyof Finishes, v: string) => {
    const f = { ...state.finishes, [k]: v } as Finishes
    engineRef.current?.setFinishes(f)
    setState((s) => ({ ...s, finishes: f }))
  }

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

  const share = async () => {
    // inside claude.ai the artifact's own Share > Copy link carries this page's #design code
    if (framed) { flash('This design is in the page link — use Share › Copy link to send it'); return }
    try { await navigator.clipboard.writeText(location.href); flash('Link copied — it opens this exact design') }
    catch { flash('Copy the address bar to share this design') }
  }

  const exteriorViews = home.views.filter((v) => v.mode !== 'walk')
  const interiorViews = home.views.filter((v) => v.mode === 'walk')

  return (
    <div className={`app mode-${mode} ${panel === 'edit' ? 'mode-edit' : ''} ${isTouch ? 'touch' : 'mouse'}`}>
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
          <button className="act glass" onClick={() => setPanel(panel === 'edit' ? null : 'edit')} aria-label="Edit"><IconEdit /></button>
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
          <button className={`design-btn ${panel === 'design' ? 'on' : ''}`} onClick={() => setPanel(panel === 'design' ? null : 'design')}>
            <IconDesign size={18} /><span>Design</span>
          </button>
        </div>
      </nav>

      {/* ---------------- walk HUD ---------------- */}
      {mode === 'walk' && room && <div className="room-label">{room}</div>}
      {mode === 'walk' && isTouch && <Joystick onChange={(x, y) => { if (engineRef.current) engineRef.current.nav.joy = { x, y } }} />}
      {hint && (
        <div className="hint glass" onClick={() => setHint(false)}>
          {isTouch ? <><b>Drag</b> to look around · <b>Tap</b> the floor to walk · <b>Stick</b> to move</> : <><b>Drag</b> to look · <b>Click</b> the floor to walk · <b>WASD</b> to move</>}
        </div>
      )}
      {mode === 'plan' && <PlanLabels engine={engineRef.current} />}

      {/* ---------------- design drawer (parts.tsx) ---------------- */}
      {panel === 'design' && (
        <DesignDrawer home={home} finishes={state.finishes} hour={state.hour} golden={golden} onSetFinish={setFinish} onHour={setHour} onClose={() => setPanel(null)} />
      )}

      {/* ---------------- collection (parts.tsx) ---------------- */}
      {(panel === 'homes' || panel === 'intro') && (
        <Collection current={home.id} intro={panel === 'intro'} onPick={(id) => (id === home.id ? setPanel(null) : goHome(id))} onClose={() => setPanel(null)} />
      )}

      {/* ---------------- heavy panels, loaded on demand ---------------- */}
      <Suspense fallback={null}>
        {panel === 'photo' && engineRef.current && <PhotoPanel engine={engineRef.current} home={home} onClose={() => setPanel(null)} onToast={flash} />}
        {panel === 'edit' && engineRef.current && <EditorPanel engine={engineRef.current} home={home} onClose={() => setPanel(null)} onToast={flash} />}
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

=== END FILE ===
=== FILE: src/ui/state.ts ===
import type { Finishes, HomeSpec, SiteSpec } from '../model/spec'
import { HOUR_MAX, HOUR_MIN } from '../engine/sky'
import { DOOR_FINISHES, FRAME_COLORS, INTERIOR_PALETTES, METAL_FINISHES, SIDING_FINISHES, STUCCO_FINISHES, TRIM_FINISHES } from '../engine/materials'

export type Panel = null | 'design' | 'homes' | 'photo' | 'edit' | 'info' | 'intro'

export interface AppState {
  homeId: string
  finishes: Finishes
  /** time of day in hours (HOUR_MIN..HOUR_MAX from engine/sky) */
  hour: number
  viewId: string | null
}

/** the hour a named sky maps to — a home without a share code opens at this hour */
export function hourForSky(sky: SiteSpec['sky']): number {
  if (sky === 'day') return 12.5
  if (sky === 'night') return 21.6
  if (sky === 'dusk' || sky === 'evening') return 20.6
  return 19.7 // golden
}

// option lists in a fixed order: the share code stores indices into these
export const FINISH_KEYS: (keyof Finishes)[] = ['siding', 'metal', 'stucco', 'roof', 'trim', 'frames', 'door', 'interior']
export const OPTIONS: Record<keyof Finishes, string[]> = {
  siding: Object.keys(SIDING_FINISHES),
  metal: Object.keys(METAL_FINISHES),
  stucco: Object.keys(STUCCO_FINISHES),
  roof: Object.keys(METAL_FINISHES),
  trim: Object.keys(TRIM_FINISHES),
  frames: Object.keys(FRAME_COLORS),
  door: Object.keys(DOOR_FINISHES),
  interior: Object.keys(INTERIOR_PALETTES),
}

/** plain, artifact-safe share code: #cuby-<home>-<finish digits base36>-<h + hour in base-36 5-min steps>-<view> */
export function encodeState(s: AppState): string {
  const digits = FINISH_KEYS.map((k) => Math.max(0, OPTIONS[k].indexOf(s.finishes[k] as string)).toString(36)).join('')
  const hour = 'h' + Math.round(s.hour * 12).toString(36)
  return `cuby-${s.homeId}-${digits}-${hour}${s.viewId ? '-' + s.viewId : ''}`
}

export function decodeState(code: string, homes: HomeSpec[]): AppState | null {
  const c = code.replace(/^#/, '')
  if (!c.startsWith('cuby-')) return null
  const body = c.slice(5)
  // home ids contain dashes: match the longest known id prefix
  const home = [...homes].sort((a, b) => b.id.length - a.id.length).find((h) => body === h.id || body.startsWith(h.id + '-'))
  if (!home) return null
  const rest = body.slice(home.id.length + 1).split('-')
  const finishes = { ...home.finishes }
  const digits = rest[0] ?? ''
  FINISH_KEYS.forEach((k, i) => {
    const d = digits[i]
    if (d === undefined) return
    const v = OPTIONS[k][parseInt(d, 36)]
    if (v) (finishes as Record<string, string>)[k] = v
  })
  return { homeId: home.id, finishes, hour: decodeHour(rest[1] ?? '', home), viewId: rest.slice(2).join('-') || null }
}

/** 'h<base36 5-minute steps since 00:00>', or one of the old time keys (golden/day/dusk/night) */
function decodeHour(field: string, home: HomeSpec): number {
  if (field.startsWith('h')) {
    const steps = parseInt(field.slice(1), 36)
    if (Number.isFinite(steps)) return Math.min(HOUR_MAX, Math.max(HOUR_MIN, steps / 12))
  }
  if (field === 'day') return 12.5
  if (field === 'dusk') return 20.6
  if (field === 'night') return 21.6
  return field === '' ? hourForSky(home.site.sky) : 19.7 // 'golden' and anything unrecognized
}

export function finishLabel(k: keyof Finishes, v: string): string {
  switch (k) {
    case 'siding': return SIDING_FINISHES[v]?.label ?? v
    case 'metal': case 'roof': return METAL_FINISHES[v]?.label ?? v
    case 'stucco': return STUCCO_FINISHES[v]?.label ?? v
    case 'trim': return TRIM_FINISHES[v]?.label ?? v
    case 'door': return DOOR_FINISHES[v]?.label ?? v
    case 'interior': return INTERIOR_PALETTES[v]?.label ?? v
    case 'frames': return v[0].toUpperCase() + v.slice(1)
  }
}

export function finishSwatch(k: keyof Finishes, v: string): string {
  switch (k) {
    case 'siding': return ({ 'natural-cedar': 'linear-gradient(90deg,#b8743d,#cf8d52 30%,#a9662f 55%,#c98447)', 'smoked-oak': 'linear-gradient(90deg,#6b5f52,#857565 35%,#5e5346 60%,#7a6b5c)', charcoal: 'linear-gradient(90deg,#2f2e2d,#3c3a38 40%,#2a2928)', weathered: 'linear-gradient(90deg,#9b9690,#b3aea7 40%,#8f8a84)' } as Record<string, string>)[v] ?? '#888'
    case 'metal': case 'roof': return METAL_FINISHES[v]?.color ?? '#555'
    case 'stucco': return STUCCO_FINISHES[v]?.color ?? '#ddd'
    case 'trim': return TRIM_FINISHES[v]?.color ?? '#111'
    case 'frames': return FRAME_COLORS[v as keyof typeof FRAME_COLORS] ?? '#111'
    case 'door': return DOOR_FINISHES[v]?.wood ? 'linear-gradient(90deg,#c9a06e,#b08454)' : DOOR_FINISHES[v]?.color ?? '#111'
    case 'interior': {
      const p = INTERIOR_PALETTES[v]
      return p ? `linear-gradient(135deg, ${p.fabric} 0 33%, ${p.cabinetTint === '#ffffff' ? '#8a6446' : p.cabinetTint} 33% 66%, ${p.tileTint === '#ffffff' ? '#d9cdb8' : p.tileTint} 66%)` : '#ccc'
    }
  }
}

export const FINISH_TITLES: Record<keyof Finishes, string> = {
  siding: 'Wood siding', metal: 'Metal panels', stucco: 'Stucco', roof: 'Roof', trim: 'Trim & posts', frames: 'Window frames', door: 'Front door', interior: 'Interior palette',
}

=== END FILE ===
=== FILE: src/ui/parts.tsx ===
import { useMemo, useState } from 'react'
import type { Finishes, HomeSpec } from '../model/spec'
import { HOMES } from '../model/homes'
import { formatHour, HOUR_MAX, HOUR_MIN } from '../engine/sky'
import { FINISH_TITLES, finishLabel, finishSwatch, OPTIONS } from './state'
import { IconClose } from './icons'

/** hour setter shared by the floating time card and the Design drawer: live drags commit=false, releases commit=true */
export type HourFn = (hour: number, commit: boolean) => void

const STEP = 1 / 12 // 5-minute steps

/** slider + formatted time + preset chips; the drag drives the engine live, React state commits on release */
export function TimeControl({ hour, golden, onHour }: { hour: number; golden: number; onHour: HourFn }) {
  const [live, setLive] = useState<number | null>(null)
  const shown = live ?? hour
  const commit = () => { if (live !== null) { setLive(null); onHour(live, true) } }
  const chips: [string, number][] = [['Morning', 8.5], ['Midday', 12.5], ['Golden hour', golden], ['Night', 21.75]]
  return (
    <div className="tod">
      <div className="tod-time">{formatHour(shown)}</div>
      <input
        className="tod-slider" type="range" min={HOUR_MIN} max={HOUR_MAX} step={STEP} value={shown} aria-label="Time of day"
        onChange={(e) => { const h = Number(e.target.value); setLive(h); onHour(h, false) }}
        onPointerUp={commit} onKeyUp={commit} onBlur={commit}
      />
      <div className="tod-chips">
        {chips.map(([label, h]) => (
          <button key={label} className={Math.abs(shown - h) < STEP / 2 ? 'on' : ''} onClick={() => { setLive(null); onHour(h, true) }}>{label}</button>
        ))}
      </div>
    </div>
  )
}

export function DesignDrawer({ home, finishes, hour, golden, onSetFinish, onHour, onClose }: {
  home: HomeSpec
  finishes: Finishes
  hour: number
  golden: number
  onSetFinish: (k: keyof Finishes, v: string) => void
  onHour: HourFn
  onClose: () => void
}) {
  return (
    <aside className="drawer glass" aria-label="Design">
      <div className="drawer-head"><span>Design · {home.name}</span><button onClick={onClose} aria-label="Close"><IconClose /></button></div>
      <div className="drawer-body">
        <div className="group">
          <div className="group-title">Light</div>
          <TimeControl hour={hour} golden={golden} onHour={onHour} />
        </div>
        {home.finishOptions.map((k) => (
          <div className="group" key={k}>
            <div className="group-title">{FINISH_TITLES[k]} <em>{finishLabel(k, finishes[k] as string)}</em></div>
            <div className="swatches">
              {OPTIONS[k].map((v) => (
                <button key={v} title={finishLabel(k, v)} className={`sw ${finishes[k] === v ? 'on' : ''} ${k === 'interior' ? 'wide' : ''}`} onClick={() => onSetFinish(k, v)}>
                  <i style={{ background: finishSwatch(k, v) }} />
                  {k === 'interior' && <span>{finishLabel(k, v)}</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </aside>
  )
}

export function Collection({ current, intro, onPick, onClose }: { current: string; intro: boolean; onPick: (id: string) => void; onClose: () => void }) {
  const groups = useMemo(() => {
    const m = new Map<string, HomeSpec[]>()
    for (const h of HOMES) { const l = m.get(h.collection) ?? []; l.push(h); m.set(h.collection, l) }
    return [...m.entries()]
  }, [])
  const [filter, setFilter] = useState<string>('All')
  const list = filter === 'All' ? HOMES : HOMES.filter((h) => h.collection === filter)
  return (
    <div className="collection" role="dialog" aria-label="Cuby homes">
      <div className="col-head">
        <div>
          <div className="col-kicker">Cuby · Endless custom design</div>
          <h2>{intro ? 'Choose a home to explore' : 'All homes'}</h2>
          <p>{HOMES.length} plans you can walk through, restyle and edit. Switch any time with the arrows at the top.</p>
        </div>
        <button className="col-close" onClick={onClose} aria-label="Close"><IconClose /></button>
      </div>
      <div className="filters">
        {['All', ...groups.map(([g]) => g)].map((g) => <button key={g} className={filter === g ? 'on' : ''} onClick={() => setFilter(g)}>{g}</button>)}
      </div>
      <div className="grid">
        {list.map((h) => {
          const i = HOMES.indexOf(h)
          return (
            <button key={h.id} className={`home-card ${h.id === current ? 'current' : ''}`} onClick={() => onPick(h.id)}>
              <div className="thumb" style={{ backgroundImage: `url(./assets/thumbs/${h.id}.webp)` }}>
                <span className="num">{String(i + 1).padStart(2, '0')}</span>
                {h.id === current && <span className="badge">Viewing</span>}
              </div>
              <div className="hc-body">
                <div className="hc-kicker">{h.collection}</div>
                <div className="hc-title">{h.name}</div>
                <div className="hc-facts">{h.facts.beds} bd · {h.facts.baths} ba · {h.facts.sqft.toLocaleString()} sf · {h.facts.stories > 1 ? `${h.facts.stories} stories` : '1 story'}</div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

=== END FILE ===
=== FILE: src/ui/icons.tsx ===
// Minimal line icons (24px grid, 1.6 stroke) in the Cuby catalogue style.
type P = { size?: number }
const S = ({ size = 20, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
)

export const IconExterior = (p: P) => <S {...p}><path d="M3 20h18" /><path d="M5 20V10l7-5 7 5v10" /><path d="M10 20v-5h4v5" /></S>
export const IconWalk = (p: P) => <S {...p}><circle cx="12" cy="4.5" r="1.6" /><path d="M9 21l2-6-2-3 1.5-4.5L14 9l2 3" /><path d="M11 15l3 2 1 4" /></S>
export const IconPlan = (p: P) => <S {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="1" /><path d="M3.5 12h7v8.5M10.5 3.5V8M14 12h6.5M14 12v3" /></S>
export const IconHomes = (p: P) => <S {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="1" /><rect x="13.5" y="3.5" width="7" height="7" rx="1" /><rect x="3.5" y="13.5" width="7" height="7" rx="1" /><rect x="13.5" y="13.5" width="7" height="7" rx="1" /></S>
export const IconDesign = (p: P) => <S {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="8.5" cy="10" r="1.3" /><circle cx="12" cy="7.5" r="1.3" /><circle cx="15.5" cy="10" r="1.3" /><path d="M12 20.5c-1.5 0-2-1-2-2s.8-1.8 2-1.8 2 .8 3 0" /></S>
export const IconShare = (p: P) => <S {...p}><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" /><path d="M5 12v7.5h14V12" /></S>
export const IconCamera = (p: P) => <S {...p}><path d="M4 7.5h3l1.6-2.5h6.8L17 7.5h3v11H4z" /><circle cx="12" cy="13" r="3.4" /></S>
export const IconEdit = (p: P) => <S {...p}><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></S>
export const IconPrev = (p: P) => <S {...p}><path d="M14.5 5.5 8 12l6.5 6.5" /></S>
export const IconNext = (p: P) => <S {...p}><path d="M9.5 5.5 16 12l-6.5 6.5" /></S>
export const IconClose = (p: P) => <S {...p}><path d="M6 6l12 12M18 6 6 18" /></S>
export const IconSun = (p: P) => <S {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M5.2 18.8l1.4-1.4M17.4 6.6l1.4-1.4" /></S>
export const IconMoon = (p: P) => <S {...p}><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" /></S>
export const IconInfo = (p: P) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.01" /></S>
export const IconExpand = (p: P) => <S {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></S>
export const IconPin = (p: P) => <S {...p}><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></S>

export function CubyMark({ size = 22 }: { size?: number }) {
  // isometric cube mark echoing the Cuby logo
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 2 21 7v10l-9 5-9-5V7z" fill="currentColor" opacity="0.92" />
      <path d="M12 12 21 7M12 12 3 7M12 12v10" stroke="#0b0d0c" strokeWidth="1.4" fill="none" />
      <path d="M12 12 3 7 12 2l9 5z" fill="#0b0d0c" opacity="0.18" />
    </svg>
  )
}

=== END FILE ===
=== FILE: src/ui/styles.css ===
@font-face { font-family: 'Chakra Petch'; font-weight: 400; font-display: swap; src: url('./chakra-petch-400.woff2') format('woff2'); }
@font-face { font-family: 'Chakra Petch'; font-weight: 500; font-display: swap; src: url('./chakra-petch-500.woff2') format('woff2'); }
@font-face { font-family: 'Chakra Petch'; font-weight: 600; font-display: swap; src: url('./chakra-petch-600.woff2') format('woff2'); }

:root {
  --glass: rgba(12, 14, 13, 0.58);
  --glass-hi: rgba(12, 14, 13, 0.8);
  --line: rgba(255, 255, 255, 0.14);
  --line-hi: rgba(255, 255, 255, 0.32);
  --text: #f4f2ec;
  --muted: rgba(244, 242, 236, 0.62);
  --accent: #e9d3a6;
  --r: 14px;
  --safe-b: max(12px, env(safe-area-inset-bottom));
  --safe-t: max(10px, env(safe-area-inset-top));
  color-scheme: dark;
  font-family: 'Chakra Petch', system-ui, sans-serif;
  font-weight: 500;
  color: var(--text);
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
* { box-sizing: border-box; }
html, body, #root { margin: 0; height: 100%; background: #0b0d0c; overflow: hidden; overscroll-behavior: none; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.app { position: fixed; inset: 0; user-select: none; -webkit-user-select: none; }
.stage { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
.stage:active { cursor: grabbing; }
.mode-walk .stage { cursor: crosshair; }

.glass {
  background: var(--glass);
  -webkit-backdrop-filter: blur(18px) saturate(1.25);
  backdrop-filter: blur(18px) saturate(1.25);
  border: 1px solid var(--line);
  border-radius: var(--r);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.22);
}

/* ------------------------------------------------------------------ top bar */
.top { position: absolute; top: var(--safe-t); left: 12px; right: 12px; display: grid; grid-template-columns: 1fr auto 1fr; gap: 10px;
  align-items: start; pointer-events: none; z-index: 5; }
.top > * { pointer-events: auto; }
.brand { justify-self: start; display: flex; align-items: center; gap: 9px; height: 44px; padding: 0 14px 0 11px; }
.brand-word { font-weight: 600; letter-spacing: 0.32em; font-size: 14px; }
.brand-sep { width: 1px; height: 16px; background: var(--line-hi); }
.brand-sub { font-size: 11px; letter-spacing: 0.24em; text-transform: uppercase; color: var(--muted); }
.switcher { display: flex; align-items: stretch; height: 52px; padding: 4px; gap: 2px; }
.sw-arrow { width: 44px; display: grid; place-items: center; border-radius: 10px; }
.sw-arrow:hover, .sw-name:hover { background: rgba(255, 255, 255, 0.07); }
.sw-name { display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 0 14px; min-width: 210px; border-radius: 10px; }
.sw-count { font-size: 10.5px; letter-spacing: 0.3em; color: var(--accent); }
.sw-title { font-size: 15px; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; white-space: nowrap; }
.actions { justify-self: end; display: flex; gap: 8px; }
.act { width: 44px; height: 44px; display: grid; place-items: center; }

/* ------------------------------------------------------------------ facts card */
.card { position: absolute; left: 12px; top: calc(var(--safe-t) + 56px); width: 300px; padding: 14px 16px 13px; z-index: 4; }
.card-kicker { font-size: 10.5px; letter-spacing: 0.22em; text-transform: uppercase; color: var(--accent); }
.card-title { margin: 6px 0 10px; font-size: 21px; line-height: 1.05; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; }
.facts { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted);
  border-top: 1px solid var(--line); padding-top: 10px; }
.facts b { color: var(--text); font-weight: 600; margin-right: 3px; }
.card-more { margin-top: 12px; font-size: 13.5px; line-height: 1.5; font-weight: 400; color: rgba(244, 242, 236, 0.85); }
.card-more p { margin: 0 0 8px; }
.card-more ul { margin: 0 0 10px; padding-left: 18px; }
.link { color: var(--accent); letter-spacing: 0.08em; font-size: 13px; }

/* ------------------------------------------------------------------ bottom: views + dock */
.bottom { position: absolute; left: 50%; transform: translateX(-50%); bottom: var(--safe-b); display: flex; flex-direction: column; align-items: center; gap: 10px;
  max-width: calc(100vw - 24px); z-index: 4; pointer-events: none; }
.bottom > * { pointer-events: auto; }
.views { display: flex; gap: 6px; overflow-x: auto; max-width: min(760px, calc(100vw - 24px)); padding: 2px; scrollbar-width: none; }
.views::-webkit-scrollbar { display: none; }
.chip { flex: none; display: flex; align-items: center; gap: 7px; height: 36px; padding: 0 13px; border-radius: 999px; font-size: 12px;
  letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); }
.chip.on { color: #111; background: var(--text); border-color: var(--text); }
.dock { display: flex; align-items: center; gap: 4px; padding: 5px; }
.modes { display: flex; gap: 3px; }
.modes button, .design-btn { display: flex; align-items: center; gap: 8px; height: 46px; padding: 0 16px; border-radius: 10px;
  font-size: 13px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); }
.modes button.on { color: #111; background: var(--text); }
.modes button:not(.on):hover, .design-btn:hover { background: rgba(255, 255, 255, 0.07); color: var(--text); }
.design-btn.on { color: var(--text); background: rgba(255, 255, 255, 0.12); }
.dock-sep { width: 1px; height: 26px; background: var(--line); margin: 0 4px; }

/* ------------------------------------------------------------------ walk HUD */
.room-label { position: absolute; top: calc(var(--safe-t) + 66px); left: 50%; transform: translateX(-50%); font-size: 12px; letter-spacing: 0.3em;
  text-transform: uppercase; padding: 6px 14px; border-radius: 999px; background: rgba(0, 0, 0, 0.35); z-index: 3; pointer-events: none; }
.hint { position: absolute; top: 46%; left: 50%; transform: translate(-50%, -50%); padding: 14px 20px; font-size: 14px; letter-spacing: 0.04em;
  text-align: center; max-width: calc(100vw - 40px); z-index: 6; animation: fade 4.2s ease forwards; }
.hint b { color: var(--accent); font-weight: 600; }
@keyframes fade { 0%, 80% { opacity: 1; } 100% { opacity: 0; } }
.joystick { position: absolute; left: 22px; bottom: calc(var(--safe-b) + 128px); width: 120px; height: 120px; border-radius: 50%;
  background: radial-gradient(circle, rgba(0, 0, 0, 0.12), rgba(0, 0, 0, 0.32)); border: 1px solid var(--line-hi); z-index: 5; touch-action: none; }
.joystick i { position: absolute; left: 50%; top: 50%; width: 52px; height: 52px; margin: -26px 0 0 -26px; border-radius: 50%;
  background: rgba(255, 255, 255, 0.82); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35); transition: transform 0.08s; }
.joystick.on i { transition: none; background: #fff; }

/* ------------------------------------------------------------------ time of day */
/* invisible layer under the top bar: a tap anywhere outside the card closes it */
.scrim { position: absolute; left: 0; right: 0; top: calc(var(--safe-t) + 56px); bottom: 0; z-index: 7; }
/* the card floats above the whole bottom cluster (chips + dock) */
.timecard { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(var(--safe-b) + 112px); width: min(420px, calc(100vw - 24px));
  padding: 14px 18px 13px; z-index: 8; animation: pop 0.22s ease; }
/* in touch walk mode it also clears the joystick */
.touch.mode-walk .timecard { bottom: calc(var(--safe-b) + 262px); }
@keyframes pop { from { opacity: 0; transform: translateX(-50%) translateY(10px); } to { opacity: 1; transform: translateX(-50%); } }
.tod { display: flex; flex-direction: column; gap: 7px; }
.tod-time { font-size: 25px; font-weight: 600; letter-spacing: 0.14em; }
.tod-slider { display: block; -webkit-appearance: none; appearance: none; width: 100%; height: 44px; margin: 0; background: transparent; cursor: pointer; }
.tod-slider::-webkit-slider-runnable-track { height: 10px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.18);
  background: linear-gradient(90deg, #0f1636 0%, #1e2b58 7%, #c0703f 12%, #f5c684 18%, #bcd8ee 36%, #a9cbe6 52%, #f5b06a 76%, #e08a6e 84%, #6b4a74 92%, #0f1636 100%); }
.tod-slider::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 24px; height: 24px; margin-top: -6px; border-radius: 50%;
  background: var(--text); border: 2px solid var(--accent); box-shadow: 0 2px 10px rgba(0, 0, 0, 0.45); }
.tod-slider::-moz-range-track { height: 10px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.18);
  background: linear-gradient(90deg, #0f1636 0%, #1e2b58 7%, #c0703f 12%, #f5c684 18%, #bcd8ee 36%, #a9cbe6 52%, #f5b06a 76%, #e08a6e 84%, #6b4a74 92%, #0f1636 100%); }
.tod-slider::-moz-range-thumb { width: 20px; height: 20px; border-radius: 50%; background: var(--text); border: 2px solid var(--accent);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.45); }
.tod-chips { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.tod-chips button { height: 34px; padding: 0 4px; border-radius: 9px; border: 1px solid var(--line); font-size: 11px; letter-spacing: 0.06em;
  text-transform: uppercase; color: var(--muted); white-space: nowrap; overflow: hidden; }
.tod-chips button.on { color: #111; background: var(--text); border-color: var(--text); }
@media (max-width: 430px) { .tod-chips { grid-template-columns: repeat(2, 1fr); } }

/* ------------------------------------------------------------------ plan labels */
.plan-labels { position: absolute; inset: 0; pointer-events: none; z-index: 2; overflow: hidden; }
.plan-label { position: absolute; left: 0; top: 0; display: flex; flex-direction: column; align-items: center; margin: -18px 0 0 -60px; width: 120px;
  text-align: center; text-shadow: 0 1px 6px rgba(0, 0, 0, 0.7); }
.plan-label b { font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; font-weight: 600; }
.plan-label span { font-size: 10.5px; letter-spacing: 0.12em; color: var(--accent); }

/* ------------------------------------------------------------------ drawers */
.drawer, .photo { position: absolute; right: 16px; top: calc(var(--safe-t) + 64px); bottom: calc(var(--safe-b) + 6px); width: 360px; display: flex;
  flex-direction: column; z-index: 6; overflow: hidden; background: var(--glass-hi); }
.photo { bottom: auto; }
.drawer-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 14px 12px 18px; border-bottom: 1px solid var(--line);
  font-size: 12px; letter-spacing: 0.2em; text-transform: uppercase; }
.drawer-head span { display: flex; align-items: center; gap: 8px; }
.drawer-head button { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 8px; }
.drawer-body { overflow-y: auto; padding: 6px 18px 18px; }
.group { padding: 14px 0; border-bottom: 1px solid var(--line); }
.group:last-child { border-bottom: 0; }
.group-title { font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; color: var(--muted); margin-bottom: 10px; display: flex; justify-content: space-between; gap: 8px; }
.group-title em { font-style: normal; color: var(--text); letter-spacing: 0.08em; }
.swatches { display: flex; flex-wrap: wrap; gap: 8px; }
.sw { width: 44px; height: 44px; border-radius: 50%; padding: 3px; border: 1px solid transparent; }
.sw i { display: block; width: 100%; height: 100%; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.18); }
.sw.on { border-color: var(--text); }
.sw.wide { width: auto; height: auto; border-radius: 10px; display: flex; align-items: center; gap: 10px; padding: 5px 12px 5px 5px; border: 1px solid var(--line); }
.sw.wide i { width: 34px; height: 34px; border-radius: 7px; flex: none; }
.sw.wide span { font-size: 12.5px; letter-spacing: 0.06em; }
.sw.wide.on { border-color: var(--text); background: rgba(255, 255, 255, 0.08); }

.photo-body { padding: 16px 18px 18px; font-size: 13.5px; line-height: 1.5; font-weight: 400; }
.photo-body p { margin: 0 0 14px; }
.photo-body small { display: block; margin-top: 10px; color: var(--muted); }
.primary { height: 44px; padding: 0 18px; border-radius: 10px; background: var(--text); color: #111; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; font-size: 12.5px; }
.photo-actions { display: flex; gap: 8px; margin-top: 14px; }
.photo-actions button:not(.primary) { height: 44px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--line-hi); font-size: 12.5px; letter-spacing: 0.08em; }
.photo-meter { height: 4px; border-radius: 4px; background: rgba(255, 255, 255, 0.12); overflow: hidden; }
.photo-meter i { display: block; height: 100%; background: var(--accent); transition: width 0.25s; }
.photo-stats { display: flex; justify-content: space-between; margin-top: 10px; letter-spacing: 0.12em; text-transform: uppercase; font-size: 12px; }
.photo-stats span { color: var(--muted); }

/* ------------------------------------------------------------------ editor */
.editor { position: absolute; left: 12px; top: calc(var(--safe-t) + 56px); bottom: calc(var(--safe-b) + 6px); width: min(600px, 48vw); display: flex; flex-direction: column;
  z-index: 7; overflow: hidden; background: var(--glass-hi); }
.mode-edit .card { display: none; }
@media (min-width: 761px) { .mode-edit .views { display: none; } .mode-edit .bottom { left: auto; right: 16px; transform: none; } }
.ed-head-actions { display: flex; gap: 4px; }
.ed-head-actions button { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 8px; font-size: 18px; }
.ed-head-actions button:disabled { opacity: 0.3; }
.ed-tabs { display: flex; gap: 4px; padding: 8px 12px 0; align-items: center; }
.ed-tabs button { height: 32px; padding: 0 12px; border-radius: 8px; font-size: 11.5px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); }
.ed-tabs button.on { color: var(--text); background: rgba(255, 255, 255, 0.1); }
.ed-level { margin-left: auto; background: rgba(255, 255, 255, 0.06); color: var(--text); border: 1px solid var(--line); border-radius: 8px; height: 30px; font: inherit; font-size: 12px; padding: 0 6px; }
.ed-tools { display: flex; gap: 4px; padding: 8px 12px; flex-wrap: wrap; }
.ed-tools button { height: 34px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--line); font-size: 12px; letter-spacing: 0.08em; color: var(--muted); }
.ed-tools button.on { color: #111; background: var(--text); border-color: var(--text); }
.ed-canvas { position: relative; flex: 1 1 52%; min-height: 200px; margin: 0 12px; border-radius: 12px; overflow: hidden; border: 1px solid var(--line); }
.ed-body { flex: 1 1 40%; overflow-y: auto; padding: 10px 16px 16px; font-size: 13px; }
.ed-hint { color: var(--muted); font-weight: 400; line-height: 1.45; margin: 6px 0; }
.ed-props { padding: 4px 0 10px; }
.ed-roof { border-bottom: 1px solid var(--line); margin-bottom: 8px; }
.ed-title { font-size: 12px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--accent); margin: 6px 0 10px; }
.ed-row { display: grid; grid-template-columns: 92px 1fr; align-items: center; gap: 10px; margin: 8px 0; font-size: 12px; letter-spacing: 0.06em; color: var(--muted); }
.ed-row select, .ed-row input:not([type=range]) { background: rgba(255, 255, 255, 0.06); color: var(--text); border: 1px solid var(--line); border-radius: 8px; height: 34px; font: inherit; font-size: 13px; padding: 0 8px; min-width: 0; }
.ed-range { display: flex; align-items: center; gap: 10px; }
.ed-range input { flex: 1; accent-color: #e9d3a6; min-width: 0; }
.ed-range em { font-style: normal; min-width: 64px; text-align: right; color: var(--text); font-size: 12px; }
.ed-buttons { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
.ed-buttons button, .ed-file button, .ed-import { height: 38px; padding: 0 14px; border-radius: 9px; border: 1px solid var(--line-hi); font-size: 12.5px; letter-spacing: 0.06em; display: inline-flex; align-items: center; }
.ed-buttons .danger, .ed-file .danger { border-color: rgba(255, 120, 100, 0.5); color: #ffb3a6; }
.ed-file { display: flex; flex-direction: column; gap: 8px; align-items: stretch; }
.ed-file .primary { justify-content: center; }
.ed-import { position: relative; cursor: pointer; }
.ed-import input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.ed-cat { margin: 8px 0 12px; }
.ed-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ed-chips button { height: 32px; padding: 0 11px; border-radius: 999px; border: 1px solid var(--line); font-size: 12px; color: var(--muted); }
.ed-chips button.on { color: #111; background: var(--text); }

/* ------------------------------------------------------------------ collection */
.collection { position: absolute; inset: 0; z-index: 8; overflow-y: auto; padding: calc(var(--safe-t) + 18px) 28px 40px;
  background: linear-gradient(180deg, rgba(10, 12, 11, 0.9), rgba(10, 12, 11, 0.97) 40%); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
  animation: rise 0.35s ease; }
@keyframes rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.col-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; max-width: 1240px; margin: 0 auto; }
.col-kicker { font-size: 11px; letter-spacing: 0.3em; text-transform: uppercase; color: var(--accent); }
.col-head h2 { margin: 8px 0 8px; font-size: clamp(26px, 4vw, 40px); letter-spacing: 0.14em; text-transform: uppercase; font-weight: 600; }
.col-head p { margin: 0; color: var(--muted); font-size: 14px; font-weight: 400; max-width: 560px; line-height: 1.5; }
.col-close { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--line); display: grid; place-items: center; flex: none; }
.filters { display: flex; gap: 6px; flex-wrap: wrap; max-width: 1240px; margin: 22px auto 18px; }
.filters button { height: 34px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line); font-size: 11.5px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); }
.filters button.on { color: #111; background: var(--text); border-color: var(--text); }
.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; max-width: 1240px; margin: 0 auto; }
.grid .home-card:first-child { grid-column: span 2; }
.grid .home-card:first-child .thumb { aspect-ratio: 16 / 7.3; }
@media (max-width: 1000px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .grid .home-card:first-child { grid-column: span 2; } }
.home-card { text-align: left; border-radius: 16px; overflow: hidden; border: 1px solid var(--line); background: rgba(255, 255, 255, 0.03); transition: transform 0.2s, border-color 0.2s; }
.home-card:hover { transform: translateY(-3px); border-color: var(--line-hi); }
.home-card.current { border-color: var(--accent); }
.thumb { position: relative; aspect-ratio: 16 / 10; background: linear-gradient(135deg, #2b3a33, #6d6150) center / cover; }
.thumb .num { position: absolute; left: 12px; top: 10px; font-size: 12px; letter-spacing: 0.3em; text-shadow: 0 1px 6px rgba(0, 0, 0, 0.6); }
.thumb .badge { position: absolute; right: 10px; top: 10px; font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase; padding: 4px 9px; border-radius: 999px; background: var(--accent); color: #111; }
.hc-body { padding: 13px 15px 15px; }
.hc-kicker { font-size: 10.5px; letter-spacing: 0.22em; text-transform: uppercase; color: var(--accent); }
.hc-title { font-size: 18px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; margin: 5px 0 6px; }
.hc-facts { font-size: 12px; letter-spacing: 0.08em; color: var(--muted); text-transform: uppercase; }

/* ------------------------------------------------------------------ loading + toast */
.loading { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; z-index: 9;
  background: radial-gradient(circle at 50% 45%, rgba(20, 24, 22, 0.86), rgba(8, 9, 9, 0.97)); transition: opacity 0.6s, visibility 0.6s; }
.loading.done { opacity: 0; visibility: hidden; pointer-events: none; }
.loading-name { font-size: 22px; letter-spacing: 0.3em; text-transform: uppercase; font-weight: 600; }
.loading-bar { width: 200px; height: 2px; background: rgba(255, 255, 255, 0.14); overflow: hidden; }
.loading-bar i { display: block; height: 100%; background: var(--accent); transition: width 0.4s; }
.loading-label { font-size: 11px; letter-spacing: 0.26em; text-transform: uppercase; color: var(--muted); }
.toast { position: absolute; left: 50%; top: calc(var(--safe-t) + 70px); transform: translateX(-50%); padding: 10px 16px; font-size: 13px; z-index: 10; }

/* ------------------------------------------------------------------ phones */
@media (max-width: 760px) {
  .top { grid-template-columns: auto 1fr auto; left: 8px; right: 8px; gap: 6px; }
  .brand { height: 44px; padding: 0 10px; }
  .brand-word, .brand-sep, .brand-sub { display: none; }
  .switcher { height: 48px; padding: 3px; min-width: 0; }
  .sw-arrow { width: 38px; }
  .sw-name { min-width: 0; flex: 1; padding: 0 6px; }
  .sw-title { font-size: 13px; letter-spacing: 0.1em; overflow: hidden; text-overflow: ellipsis; max-width: 46vw; }
  .actions { gap: 6px; }
  /* keep info, the time button and share; hide the rest */
  .actions .act:not(:last-child):not(:first-child):not(.time-btn) { display: none; }
  .act { width: 44px; height: 48px; }
  .card { left: 8px; right: 8px; width: auto; top: calc(var(--safe-t) + 58px); bottom: auto; padding: 10px 14px; }
  .card-title { font-size: 17px; margin: 3px 0 6px; }
  .facts { padding-top: 6px; font-size: 11px; }
  .card:not(.open) .card-kicker { display: none; }
  .mode-walk .card:not(.open) { display: none; }
  .bottom { left: 8px; right: 8px; transform: none; max-width: none; align-items: stretch; }
  .views { max-width: none; }
  .dock { justify-content: space-between; }
  .modes { flex: 1; }
  .modes button { flex: 1; flex-direction: column; gap: 3px; height: 56px; padding: 0 4px; font-size: 10.5px; letter-spacing: 0.1em; justify-content: center; }
  .design-btn { flex-direction: column; gap: 3px; height: 56px; padding: 0 10px; font-size: 10.5px; justify-content: center; }
  .dock-sep { display: none; }
  .drawer, .photo { left: 0; right: 0; bottom: 0; top: auto; width: auto; max-height: 64vh; border-radius: 18px 18px 0 0; padding-bottom: env(safe-area-inset-bottom); }
  .editor { left: 0; right: 0; bottom: 0; top: 34vh; width: auto; border-radius: 18px 18px 0 0; }
  .ed-canvas { flex-basis: 48%; }
  .collection { padding: calc(var(--safe-t) + 12px) 14px 30px; }
  .grid { grid-template-columns: 1fr; gap: 12px; }
  .grid .home-card:first-child { grid-column: auto; }
  .grid .home-card:first-child .thumb { aspect-ratio: auto; }
  .home-card { display: grid; grid-template-columns: 42% 1fr; }
  .thumb { aspect-ratio: auto; min-height: 104px; }
  .hc-title { font-size: 15px; }
  .joystick { bottom: calc(var(--safe-b) + 120px); }
  .room-label { top: calc(var(--safe-t) + 58px); }
}

=== END FILE ===