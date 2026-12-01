import { useEffect, useId, useRef, useState } from 'react'
import type { Finishes, HomeSpec } from '../model/spec'
import { INTERIOR_COLORS, COLOR_TARGETS, PAINT_FINISHES, faceColorKey } from '../model/surfaceColor'
import type { InteriorColorTarget, SurfaceColorEditor } from '../model/surfaceColor'
import { SurfaceColorControl } from './LuxuryColorWheel'
import { DEFAULT_WALL_FINISH, WALL_FINISHES, wallRoomKey } from '../model/wallFinish'
import { baseEstimate, hasPreviewChanges, packageGroups, validUpgrade, type PackageGroup, type Upgrades } from '../model/configuration'
import { authoredStyle, EMPTY_EXTERIOR, EXTERIOR_SLOT_LABELS, exteriorStyle, exteriorZones } from '../model/exterior'
import type { ExteriorDesign } from '../model/exterior'
import type { ComparisonStills, Engine } from '../engine/Engine'
import { QUALITY_MODES, type QualityMode } from '../engine/quality'
import { LOOKS, type Look } from '../engine/looks'
import { CubyMark, IconClose, IconPrev, IconShare, IconSun } from './icons'
import { PanelSurface, Selection } from './motion'
import { SkyControl } from './parts'
import { ExteriorPalette } from './ExteriorPalette'
import { StylePicker } from './StylePicker'
import { hasInteriorPackages } from '../furniture/interiorPackages'
import { interiorPalette } from '../engine/materials'
import { hasLaInteriors, laStyleWallDefault } from '../model/homes/laRebuildStyles'
import type { SkyMode } from '../engine/weather'
import { finishLabel, finishSwatch, type AppState } from './state'
import './configurator.css'

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const delta = (price: number) => price ? `+${usd.format(price)}` : 'Included'

interface Props {
  home: HomeSpec
  state: AppState
  engine: Engine | null
  ready: boolean
  colorEditor: SurfaceColorEditor
  graphics: QualityMode
  onGraphics: (mode: QualityMode) => void
  onPerformanceReport: () => void
  shareLink: string
  hasSaved: boolean
  roomName: string | null
  canUndoWallPaint: boolean
  onStartWallPainting: () => void
  onUndoWallPaint: () => void
  onWallDefault: (room: string, finish: number) => void
  onChange: (finishes: Finishes, upgrades: Upgrades) => void
  onExterior: (design: ExteriorDesign) => void
  onUndo: () => void
  onRedo: () => void
  canUndo: boolean
  canRedo: boolean
  onSky?: (sky: SkyMode) => void
  onSunStudy?: () => void
  onLook: (look: Look) => void
  onSave: () => boolean
  onLoad: () => boolean
  onShare: () => Promise<boolean>
  onCompare: (style?: string) => Promise<ComparisonStills>
  loadingStyle: string | null
  canUndoInterior: boolean
  canRedoInterior: boolean
  onUndoInterior: () => void
  onRedoInterior: () => void
  onStyleTour: () => void
  onClose: () => void
}

export function DesignDrawer({
  home, state, engine, ready, colorEditor, graphics, onGraphics, onPerformanceReport, shareLink, hasSaved, roomName, canUndoWallPaint, onStartWallPainting,
  onUndoWallPaint, onWallDefault, onChange, onExterior, onUndo, onRedo, canUndo, canRedo,
  onSky, onSunStudy, onLook, onSave, onLoad, onShare, onCompare, onClose,
  loadingStyle, canUndoInterior, canRedoInterior, onUndoInterior, onRedoInterior, onStyleTour,
}: Props) {
  const { finishes, upgrades, look, exterior = EMPTY_EXTERIOR } = state
  const lookSelectionId = useId()
  const styled = hasInteriorPackages(home)
  const [screen, setScreen] = useState<'overview' | 'style' | 'exterior' | 'interior' | 'packages' | 'settings' | 'walls' | 'review'>('overview')
  const [interiorTarget, setInteriorTarget] = useState<InteriorColorTarget>('walls')
  const feature = useRef<string>(undefined)
  const colorTarget = interiorTarget === 'feature' && feature.current ? faceColorKey(feature.current) : interiorTarget
  const [fps, setFps] = useState(0)
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    if (screen !== 'settings' || !engine) return
    const read = () => { setFps(engine.fps); setIdle(engine.idleRendering) }
    read()
    const interval = setInterval(read, 700)
    return () => clearInterval(interval)
  }, [engine, screen])
  const previousScreen = useRef<Exclude<typeof screen, 'review'>>('exterior')
  const [selectedRoom, setSelectedRoom] = useState<string>()
  const [active, setActive] = useState<PackageGroup['key'] | null>('interior')
  const [codeOpen, setCodeOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [compare, setCompare] = useState<{ stills?: ComparisonStills; error?: boolean; labels?: [string, string] } | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const codeInput = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const groups = packageGroups(home, finishes, upgrades)
  const base = baseEstimate(home)
  const total = base.price + groups.reduce((sum, { selected }) => sum + selected.delta, 0)
  const canCompare = ready && (!!Object.keys(state.colors ?? {}).length || hasPreviewChanges(home, finishes, upgrades, exterior) || !!Object.keys(state.variants ?? {}).length
    || Object.keys(state.wallPaint.rooms).length > 0 || Object.keys(state.wallPaint.faces).length > 0)
  const rooms = home.levels.flatMap((level) => level.rooms.map((room) => ({
    key: wallRoomKey(level.id, room.id), name: room.name, level: level.name,
  })))
  const room = rooms.find(({ key }) => key === selectedRoom) ?? rooms.find(({ name }) => name === roomName) ?? rooms[0]

  function goTo(next: typeof screen) {
    if (screen !== 'review') previousScreen.current = screen
    setScreen(next)
    setCodeOpen(false)
    setNotice('')
    body.current?.scrollTo(0, 0)
    if (next === 'review' || screen === 'review') {
      requestAnimationFrame(() => {
        if (navigator.userActivation?.isActive ?? true) heading.current?.focus()
      })
    }
  }

  function choose(group: PackageGroup, id: string) {
    if (group.key === 'interior') {
      onChange({ ...finishes, interior: id }, upgrades)
    } else if (id === 'standard' || validUpgrade(home, group.key, id)) {
      const next = { ...upgrades }
      if (id === 'standard') delete next[group.key]
      else Object.assign(next, { [group.key]: id })
      onChange(finishes, next)
    }
  }

  async function startCompare(other?: string) {
    const labels: [string, string] | undefined = styled
      ? [interiorPalette(other ?? home.finishes.interior).label, interiorPalette(finishes.interior).label] : undefined
    setCompare({ labels })
    try { setCompare({ stills: await onCompare(other), labels }) }
    catch { setCompare({ error: true, labels }) }
  }

  async function share() {
    setCodeOpen(true)
    const copied = await onShare()
    setNotice(copied ? 'Link copied.' : 'Copy the link below, or use the viewer’s Share button.')
    if (navigator.userActivation?.isActive ?? true) codeInput.current?.focus()
  }

  return (
    <PanelSurface id="design-panel" className={`drawer configurator glass${screen === 'style' ? ' style-screen' : ''} config-screen-${screen}`} label="Home configurator">
      <header className="config-head">
        <div>
          {screen !== 'overview' && <p>{home.name}</p>}
          <h2 ref={heading} tabIndex={-1}>{screen === 'review' ? 'Your configuration' : screen === 'style' ? 'Interior style' : 'Design'}</h2>
        </div>
        <button className="config-close" onClick={onClose} aria-label="Close design" data-panel-focus><IconClose /></button>
      </header>

      {screen === 'review' ? (
        <button className="config-back" onClick={() => goTo(previousScreen.current)}><IconPrev size={14} /> Back to design</button>
      ) : (
        <div className="config-toolbar">
          <div className="config-tabs" role="group" aria-label="Design controls">
            {styled && <button aria-pressed={screen === 'style'} onClick={() => goTo('style')}>Style</button>}
            <button aria-pressed={screen === 'interior'} onClick={() => goTo('interior')}>Interior</button>
            <button aria-pressed={screen === 'exterior'} onClick={() => goTo('exterior')}>Exterior</button>
            <button aria-pressed={screen === 'packages'} onClick={() => goTo('packages')}>Packages</button>
            <button aria-pressed={screen === 'settings'} onClick={() => goTo('settings')}>View</button>
            <button aria-pressed={screen === 'walls'} onClick={() => goTo('walls')}>Walls</button>
          </div>
          {screen !== 'style' && screen !== 'overview' && <div className="config-toolbar-actions"><button className="config-compare-btn" disabled={!canCompare}
            title={canCompare ? undefined : 'Choose a previewable option to compare'}
            onClick={() => void startCompare()}><span aria-hidden="true" className="config-compare-icon" />Compare</button>
          {screen === 'exterior' && <button className="config-review-btn" onClick={() => goTo('review')}>Review</button>}</div>}
        </div>
      )}

      {screen !== 'overview' && <div className={screen === 'exterior' ? 'config-body exterior-body' : 'config-body'} ref={body}>
        {screen === 'style' && <StylePicker home={home} active={finishes.interior} ready={ready} loading={loadingStyle}
          canUndo={canUndoInterior} canRedo={canRedoInterior} undo={onUndoInterior} redo={onRedoInterior}
          choose={(id) => onChange({ ...finishes, interior: id }, upgrades)} compare={(id) => void startCompare(id)} tour={onStyleTour} />}
        {screen === 'exterior' && <ExteriorPalette engine={engine} home={home} finishes={finishes} design={exterior} colorEditor={colorEditor}
          onDesign={onExterior} onFinish={(next) => onChange(next, upgrades)} undo={onUndo} redo={onRedo} canUndo={canUndo} canRedo={canRedo} />}
        {screen === 'interior' && <section className="interior-colours" aria-label="Interior colours">
          <label className="config-paint-target">Interior surface
            <select aria-label="Interior surface" value={interiorTarget} onChange={(event) => {
              const target = event.currentTarget.value as InteriorColorTarget
              if (target === 'feature') feature.current = engine?.featureWall()?.id
              setInteriorTarget(target)
            }}>
              {Object.entries(INTERIOR_COLORS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {interiorTarget !== 'feature' || feature.current ? <SurfaceColorControl key={colorTarget} editor={colorEditor} target={colorTarget}
            wood={interiorTarget === 'cabinetry' || interiorTarget === 'baseboard'} original={{
              hex: engine?.surfaceColorDefault(colorTarget) ?? '#efebe3',
              finish: interiorTarget === 'cabinetry' ? 'stain' : 'matte',
            }} /> : <p>Choose a room with a paintable wall.</p>}
        </section>}
        {screen === 'walls' && (
          <section className="group wall-settings" aria-labelledby="room-wall-title">
            <h3 className="group-title" id="room-wall-title">Room wall finish</h3>
            {room && <>
              <label>Room
                <select aria-label="Room" value={room.key} onChange={(event) => setSelectedRoom(event.currentTarget.value)}>
                  {rooms.map(({ key, name, level }) => (
                    <option key={key} value={key}>{home.levels.length > 1 ? `${name} · ${level}` : name}</option>
                  ))}
                </select>
              </label>
              <label>Default finish
                <select aria-label="Default finish" disabled={!ready} value={state.wallPaint.rooms[room.key] ?? DEFAULT_WALL_FINISH}
                  onChange={(event) => onWallDefault(room.key, Number(event.currentTarget.value))}>
                  {WALL_FINISHES.map((finish, index) => ({ finish, index })).filter(({ finish, index }) => index === state.wallPaint.rooms[room.key] || (finish.surface !== 'limewash' && finish.surface !== 'venetian')).map(({ finish, index }) => <option key={finish.id} value={index}>{
                    hasLaInteriors(home) && index === DEFAULT_WALL_FINISH ? `Style default · ${laStyleWallDefault(finishes.interior, room.key)}` : finish.label
                  }</option>)}
                </select>
              </label>
              <p>Walls with their own finish keep it when you change the room default.</p>
            </>}
            <div className="wall-settings-actions">
              <button className="config-action" disabled={!ready} onClick={onStartWallPainting}>Paint walls in 3D</button>
              <button className="config-action secondary" disabled={!canUndoWallPaint} onClick={onUndoWallPaint}>Undo</button>
            </div>
          </section>
        )}
        {screen === 'packages' && groups.filter(({ key }) => !styled || key !== 'interior').map((group) => (
          <section className="config-group" key={group.key}>
            <h3>
              <button className="config-group-toggle" aria-expanded={active === group.key} aria-controls={`options-${group.key}`}
                onClick={(event) => {
                  const button = event.currentTarget
                  const opening = active !== group.key
                  setActive(opening ? group.key : null)
                  if (opening) requestAnimationFrame(() => button.scrollIntoView({ block: 'nearest' }))
                }}>
                <span><strong>{group.name}</strong><small>{group.selected.name}</small></span>
                <span className="config-group-price">{delta(group.selected.delta)}</span>
                <span className="config-chevron" aria-hidden="true" />
              </button>
            </h3>
            <div id={`options-${group.key}`} className="config-options" hidden={active !== group.key}>
              {group.options.map((option) => {
                const swatch = option.swatch ?? (group.key === 'interior' ? finishSwatch('interior', option.id) : null)
                return (
                  <button key={option.id} className="config-option" aria-pressed={group.selected.id === option.id}
                    onClick={() => choose(group, option.id)}>
                    <span className="config-option-sample" aria-hidden="true" style={swatch ? { background: swatch } : undefined}>
                      {swatch ? '' : <span />}
                    </span>
                    <span className="config-option-copy"><strong>{option.name}</strong><small>{option.description}</small></span>
                    <span className="config-option-price">{delta(option.delta)}</span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}

        {screen === 'settings' && <>
          <section className="group wall-settings" aria-label="Graphics">
            <label>Quality
              <select value={graphics} disabled={!ready} onChange={(event) => onGraphics(event.currentTarget.value as QualityMode)}>
                {QUALITY_MODES.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
              </select>
            </label>
            {engine && <p title={engine.gpu.renderer}>GPU {engine.gpu.kind} · {idle ? 'Idle' : 'Active'} · {fps > 0 ? fps : '—'} FPS</p>}
          </section>
          {(onSky || onSunStudy) && <section className="group">
            <h3 className="group-title">Sky</h3>
            {onSky && <SkyControl sky={state.sky} onSky={onSky} />}
            {onSunStudy && <button className="sun-open" onClick={onSunStudy}><IconSun size={17} /> Sun study</button>}
          </section>}
          <section className="group">
            <h3 className="group-title" id="design-look">Look</h3>
            <div className="tod-chips look-chips" role="group" aria-labelledby="design-look">
              {LOOKS.map((value) => (
                <button key={value} aria-pressed={look === value} onClick={() => onLook(value)}>
                  {look === value && <Selection id={lookSelectionId} />}<span>{value}</span>
                </button>
              ))}
            </div>
          </section>
        </>}

        {screen === 'review' && <>
          <dl className="config-summary">
            <div><dt>Base estimate<small>{base.basis}</small></dt><dd>{usd.format(base.price)}</dd></div>
            {groups.map(({ key, name, selected }) => (
              <div key={key}><dt>{name}<small>{selected.name}</small></dt><dd>{delta(selected.delta)}</dd></div>
            ))}
          </dl>
          <details className="config-custom">
            <summary>Exterior finishes</summary>
            <ul>
              {(['primary', 'secondary'] as const).map((slot, index) => {
                const finish = exteriorStyle(exterior[slot] ?? authoredStyle(exteriorZones(home)[index], finishes))
                return <li key={slot}>{EXTERIOR_SLOT_LABELS[slot]} · {finish ? `${finish.style.name} · ${finish.tone.name}` : 'Original'}</li>
              })}
              <li>Roof · {finishLabel('roof', finishes.roof)}</li>
              <li>Trim / Frames · {finishLabel('trim', finishes.trim)} / {finishLabel('frames', finishes.frames)}</li>
              <li>Accent · {finishLabel('door', finishes.door)}</li>
              {!!Object.keys(exterior.walls ?? {}).length && <li>Painted walls · {Object.keys(exterior.walls ?? {}).length}</li>}
            </ul>
          </details>
          {!!Object.keys(state.colors ?? {}).length && <details className="config-custom">
            <summary>Custom surface colours</summary>
            <ul>{Object.entries(state.colors ?? {}).map(([key, paint]) => paint && <li key={key}>
              {COLOR_TARGETS[key as keyof typeof COLOR_TARGETS] ?? 'Feature wall'} · {PAINT_FINISHES[paint.finish]} · {paint.hex.toUpperCase()}
            </li>)}</ul>
          </details>}
          <p className="config-estimate-note">Planning estimate in USD. Land, permits, taxes and site-specific work are separate.</p>
          {hasSaved && <button className="config-load" onClick={() => setNotice(onLoad() ? 'Saved configuration restored.' : 'Could not load the saved configuration.')}>Restore saved configuration</button>}
        </>}
        <button type="button" className="config-load perf-report-button" disabled={!ready}
          onClick={onPerformanceReport}>Performance report</button>
      </div>}

      {screen !== 'exterior' && screen !== 'interior' && screen !== 'overview' && <footer className="config-footer">
        <div className="config-total" aria-live="polite">
          <span>Estimated total</span>
          <strong>{usd.format(total)}</strong>
        </div>
        {screen === 'review'
          ? <div className="config-review-actions">
              <button className="config-action secondary" onClick={() => setNotice(onSave() ? 'Saved on this device.' : 'Device storage is unavailable. Use Share to keep this configuration.')}>Save</button>
              <button className="config-action" onClick={share}><IconShare size={15} /> Share</button>
            </div>
          : <button className="config-action" onClick={() => goTo('review')}>Review <span aria-hidden="true">→</span></button>}
        {screen === 'review' && <>
          {codeOpen && <input ref={codeInput} className="config-code" aria-label="Configuration link" readOnly value={shareLink} onFocus={(event) => event.currentTarget.select()} />}
          {notice && <p className="config-notice" role="status">{notice}</p>}
        </>}
      </footer>}

      {screen === 'overview' && <button className="config-overview-review" type="button" onClick={() => goTo('review')}>Review configuration <IconPrev size={12} /></button>}
      {compare && <Comparison {...compare} onClose={() => setCompare(null)} />}
    </PanelSurface>
  )
}

export function Comparison({ stills, error, labels = ['Standard', 'Current'], onClose }: {
  stills?: ComparisonStills; error?: boolean; labels?: [string, string]; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [wipe, setWipe] = useState(50)
  const waiting = !stills && !error
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  function close() {
    dialog.current?.close()
    onClose()
  }

  return (
    <dialog className="config-comparison" ref={dialog} aria-labelledby="compare-title"
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation() }}
      onCancel={(event) => { event.preventDefault(); if (!waiting) close() }}>
      <header>
        <h2 id="compare-title">Compare designs</h2>
        <button className="config-close" disabled={waiting} onClick={close} aria-label="Close comparison"><IconClose /></button>
      </header>
      {stills ? <>
        <div className="config-wipe" style={{
          width: `min(${stills.width}px, ${72 * stills.width / stills.height}dvh, calc(100vw - 50px), 1094px)`,
        }}>
          <img src={stills.after} alt={labels[1]} draggable={false} />
          <img className="config-before" src={stills.before} alt={labels[0]} draggable={false}
            style={{ clipPath: `inset(0 ${100 - wipe}% 0 0)` }} />
          <span className="config-wipe-label before">{labels[0]}</span>
          <span className="config-wipe-label after">{labels[1]}</span>
          <div className="config-wipe-line" style={{ left: `${wipe}%` }} aria-hidden="true"><span>‹ ›</span></div>
          <input type="range" aria-label="Comparison divider" aria-valuetext={`${wipe}% ${labels[0]}, ${100 - wipe}% ${labels[1]}`}
            min="0" max="100" value={wipe} onChange={(event) => setWipe(event.currentTarget.valueAsNumber)} />
        </div>
        <p>Drag to compare both designs from this view.</p>
      </> : (
        <div className="config-capture-status" role="status">
          <CubyMark size={26} />
          <p>{error ? 'Could not capture this view.' : `Capturing ${labels[0]} and ${labels[1]}…`}</p>
        </div>
      )}
    </dialog>
  )
}
