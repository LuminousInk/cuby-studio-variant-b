import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Matrix4, Vector4 } from 'three'
import type { Box3 } from 'three'
import type { Engine } from '../engine/Engine'
import { siteYaw } from '../engine/sky'
import type { NavMode } from '../nav/Navigator'
import { civilDay, civilInstant, civilMinutes, SEASONS, solarEvents, solarPosition, sunVector } from '../sun/solar'
import { selectedDayColor, sunDiagram } from '../sun/diagram'
import type { SunPoint } from '../sun/diagram'
import { comparisonDates, compass, roomKey, runSunStudy } from '../sun/study'
import type { StudySettings } from '../sun/study'
import type { DaySun } from '../sun/sunHours'
import { LOCAL_CLIMATE } from '../sun/climate'
import { hasLaInteriors } from '../model/homes/laRebuildStyles'
import { IconClose, IconExpand, IconPlan, IconSun } from './icons'
import { focusAfterRender } from './motion'
import './sun.css'

const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const label = (date: string) => dateLabel.format(Date.parse(date + 'T00:00:00Z'))
const hours = (value?: number | null) => value == null ? '—' : value.toFixed(1)
function formatHour(hour: number) {
  const minutes = Math.round(hour * 60) % 1440
  const h = Math.floor(minutes / 60)
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
const clock = (time: number | null, zone: string) => time == null ? '—' : formatHour(civilMinutes(time, zone) / 60)
const heatColor = (value: number) => `hsl(${215 - 184 * Math.min(1, value / 6)}, 87%, 57%)`
const prefix = (year: number) => `${year}-01-01`
const studyDay = (year: number, offset: number) => civilDay(prefix(year), offset)
const dayIndex = (date: string) => (Date.parse(date) - Date.parse(prefix(Number(date.slice(0, 4))))) / 86_400_000

const diagramRadius = (bounds: Box3) => Math.max(4, Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) * 0.58)

function frameSunPath(engine: Engine) {
  const bounds = engine.home?.bounds
  if (!bounds) return
  const x = (bounds.min.x + bounds.max.x) / 2
  const z = (bounds.min.z + bounds.max.z) / 2
  const radius = diagramRadius(bounds)
  const camera = engine.camera
  const bearing = Math.atan2(camera.position.x - x, camera.position.z - z)
  const east = Math.sin(bearing), south = Math.cos(bearing)
  const portrait = camera.aspect < 1
  const distance = radius * (1 + 1.6 / Math.min(1, camera.aspect))
  const side = portrait ? 0 : radius * 0.52
  engine.nav.jumpTo({
    id: 'sun-study', name: 'Sun study', mode: 'orbit', fov: 49,
    pos: [x + east * distance + south * side, bounds.min.y + distance * 0.45, z + south * distance - east * side],
    target: [x + south * side, bounds.min.y + radius * (portrait ? -0.36 : 0.35), z - east * side],
  }, { fit: false })
}

interface Props {
  engine: Engine
  mode: NavMode
  level: string
  settings: StudySettings
  onSettings: (settings: StudySettings) => void
  onMode: (mode: NavMode) => void
  onBack: () => void
  onClose: () => void
}

export function SunPanel({ engine, mode, level, settings, onSettings, onMode, onBack, onClose }: Props) {
  const { year, site } = settings
  const [collapsed, setCollapsed] = useState(false)
  const openedInOrbit = useRef(mode === 'orbit')
  const [suffix, setSuffix] = useState('03-20')
  const [hour, setHour] = useState(engine.hour)
  const [results, setResults] = useState<Record<string, DaySun>>({})
  const [progress, setProgress] = useState({ fraction: 0, stage: 'Waiting for landscape' })
  const [elapsed, setElapsed] = useState<number | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [table, setTable] = useState<'rooms' | 'windows'>('rooms')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [locationError, setLocationError] = useState('')
  const close = useRef<HTMLButtonElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const day = suffix === '02-29' && studyDay(year, 59).endsWith('03-01') ? '02-28' : suffix
  const date = `${year}-${day}`
  const lastDay = dayIndex(`${year}-12-31`)
  const dates = useMemo(() => comparisonDates(year), [year])
  const columns = dates.includes(date) ? dates : [...dates, date]
  const scene = engine.home
  const spec = engine.spec
  const yaw = engine.siteGeography?.yaw ?? (spec ? siteYaw(spec.site.sunAzimuth, spec.site.sunElevation) : 0)
  const position = useMemo(() => solarPosition(civilInstant(date, hour * 60, site.timeZone), site), [site, date, hour])
  const events = useMemo(() => solarEvents(date, site), [site, date])
  const selectedResult = results[date]?.rooms.find(({ room }) => roomKey(room) === selected)
  const current = results[date]
  useEffect(() => { focusAfterRender(close.current) }, [])
  useEffect(() => { if (openedInOrbit.current) frameSunPath(engine) }, [engine])
  useEffect(() => { if (selected) controls.current?.scrollTo({ top: 0 }) }, [selected])
  useEffect(() => { setResults({}); setSelected(null) }, [engine, scene, year, site])

  useEffect(() => {
    const controller = new AbortController()
    setProgress({ fraction: 0, stage: 'Waiting for landscape' })
    setElapsed(null)
    setError('')
    // Dragging the date slider redraws the path immediately. Trace the settled day.
    const timer = setTimeout(() => {
      const requested = dates.includes(date) ? [date, ...dates.filter((value) => value !== date)] : [date, ...dates]
      void runSunStudy(engine, site, requested, controller.signal,
        (fraction, stage) => setProgress({ fraction, stage }),
        (result) => setResults((previous) => ({ ...previous, [result.date]: result })),
      ).then(({ elapsedMs }) => {
        if (!controller.signal.aborted) setElapsed(elapsedMs)
      }).catch(() => {
        if (!controller.signal.aborted) setError('Sunlight study could not finish. Try again.')
      })
    }, 130)
    return () => { clearTimeout(timer); controller.abort() }
  }, [engine, scene, date, dates, site, retry])

  useEffect(() => {
    if (mode !== 'plan') return
    const inspect: Engine['nav']['onPlanRoomTap'] = (room) => {
      setCollapsed(false)
      setSelected(roomKey(room))
      setTable('rooms')
    }
    engine.nav.onPlanRoomTap = inspect
    return () => { if (engine.nav.onPlanRoomTap === inspect) engine.nav.onPlanRoomTap = null }
  }, [engine, mode])

  function applyLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const latitude = Number(data.get('latitude'))
    const longitude = Number(data.get('longitude'))
    const timeZone = String(data.get('zone')).trim()
    const nextYear = Number(data.get('year'))
    try { new Intl.DateTimeFormat('en', { timeZone }) }
    catch { setLocationError('Enter an IANA time zone, such as America/Los_Angeles.'); return }
    setLocationError('')
    onSettings({ site: { latitude, longitude, timeZone }, year: nextYear })
  }

  const levels = spec?.levels ?? []
  const roomName = (id: string | null, levelId: string) => {
    const room = scene?.rooms.find((r) => r.level === levelId && r.id === id)
    return room?.name ?? levels.find((candidate) => candidate.id === levelId)?.name ?? levelId
  }
  const shown = current ?? dates.map((key) => results[key]).find(Boolean)

  return <>
    <StudyOverlay engine={engine} mode={mode} level={level} day={current} date={date} settings={settings} yaw={yaw} hour={hour} selected={selected} />
    <aside className="sun-panel glass" id="sun-panel" role="dialog" aria-labelledby="sun-title">
      <header className="sun-head">
        <button type="button" className="sun-light" onClick={onBack}>Time of day</button>
        <h2 id="sun-title"><IconSun size={19} /> Sun</h2>
        <div className="sun-head-actions">
          <button className="act" aria-controls="sun-controls" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand Sun controls' : 'Minimize Sun controls'}><IconExpand size={16} /></button>
          <button ref={close} className="act" onClick={onClose} aria-label="Close Sun study"><IconClose size={19} /></button>
        </div>
      </header>
      <div className="sun-content" id="sun-controls" ref={controls} hidden={collapsed}>
        <div className="sun-progress">
          {error ? <p role="alert">{error} <button onClick={() => setRetry((value) => value + 1)}>Retry</button></p> : elapsed === null ? <>
            <progress aria-label="Sunlight analysis progress" max={1} value={progress.fraction} />
            <span>{progress.stage} · {Math.round(progress.fraction * 100)}%</span>
          </> : <span data-analysis-ms={elapsed.toFixed(0)}>Analysis complete · {(elapsed / 1000).toFixed(1)} s</span>}
        </div>
        <div className="sun-views" role="group" aria-label="Sun study view">
          <button onClick={() => frameSunPath(engine)} aria-pressed={mode === 'orbit'}><IconSun size={15} /> 3D path</button>
          <button onClick={() => onMode('plan')} aria-pressed={mode === 'plan'}><IconPlan size={15} /> Plan heat map</button>
        </div>
        {selectedResult && <div className="sun-room" aria-live="polite">
          <h3>{selectedResult.room.name}</h3>
          <p>{dates.map((key) => `${label(key)} ${hours(results[key]?.rooms.find(({ room }) => roomKey(room) === selected)?.mean)} h`).join(' · ')}</p>
          <p>{label(date)} peak {hours(selectedResult.max)} h · ≥1 m inside {hours(selectedResult.deep)} h</p>
          <p>First sun {clock(selectedResult.first, site.timeZone)} · Last {clock(selectedResult.last, site.timeZone)}</p>
        </div>}
        <label className="sun-range">
          <span>Study date <b>{label(date)}, {year}</b></span>
          <input aria-label="Study date" aria-valuetext={`${label(date)}, ${year}`} type="range" min="0" max={lastDay} value={dayIndex(date)}
            onChange={(event) => setSuffix(studyDay(year, Number(event.currentTarget.value)).slice(5))} />
        </label>
        <div className="sun-seasons" role="group" aria-label="Solstice and equinox shortcuts">
          {SEASONS.map(({ date: season, label: name, color }) =>
            <button key={season} aria-pressed={day === season} onClick={() => setSuffix(season)}><i style={{ background: color }} />{name}</button>)}
        </div>
        {mode === 'orbit' ? <>
          <label className="sun-range sun-hour">
            <span>Sun marker <b>{formatHour(hour)} · {Math.round(position.elevation)}° elevation</b></span>
            <input aria-label="Sun marker time" aria-valuetext={formatHour(hour)} type="range" min="0" max="23.92" step={1 / 12} value={hour}
              onChange={(event) => setHour(Number(event.currentTarget.value))} />
          </label>
          <p className="sun-note">{clock(events.sunrise, site.timeZone)} rise · {clock(events.solarNoon, site.timeZone)} noon · {clock(events.sunset, site.timeZone)} set</p>
        </> : mode === 'plan' && <div className="sun-legend">
          <span>Direct sun</span><span>0 h</span><i /><span>6+ h</span>
        </div>}
        <details className="sun-location">
          <summary>Location and year</summary>
          <form onSubmit={applyLocation} key={JSON.stringify(settings)}>
            <label>Latitude<input name="latitude" type="number" min="-90" max="90" step="any" defaultValue={site.latitude} required /></label>
            <label>Longitude<input name="longitude" type="number" min="-180" max="180" step="any" defaultValue={site.longitude} required /></label>
            <label>Time zone<input name="zone" type="text" defaultValue={site.timeZone} required /></label>
            <label>Year<input name="year" type="number" min="1901" max="2099" defaultValue={year} required /></label>
            <button type="submit">Apply location</button>
            {locationError && <p role="alert">{locationError}</p>}
          </form>
        </details>
        {current && <p className="sun-note">First floor sun {clock(current.first, site.timeZone)} · last {clock(current.last, site.timeZone)}</p>}
        {shown && <>
          <div className="sun-views" role="group" aria-label="Sunlight results">
            <button aria-pressed={table === 'rooms'} onClick={() => setTable('rooms')}>Rooms</button>
            <button aria-pressed={table === 'windows'} onClick={() => setTable('windows')}>Windows</button>
          </div>
          <div className="sun-table" tabIndex={0}>
            <table>
              <caption>{table === 'rooms' ? 'Average direct sun across room grid (h)' : 'Area-weighted direct sun on glazing (h)'}</caption>
              <thead><tr><th scope="col">{table === 'rooms' ? 'Room' : 'Window'}</th>
                {columns.map((key) => <th key={key} scope="col" className={key === date ? 'sun-date-active' : undefined}>{label(key)}</th>)}
              </tr></thead>
              <tbody>
                {table === 'rooms' ? shown.rooms.map(({ room }) => {
                  const key = roomKey(room)
                  return <tr key={key} className={selected === key ? 'sun-row-active' : undefined}>
                    <th scope="row"><button onClick={() => setSelected(key)}>{room.name}</button></th>
                    {columns.map((day) => <td key={day}>{hours(results[day]?.rooms.find((item) => roomKey(item.room) === key)?.mean)}</td>)}
                  </tr>
                }) : shown.windows.map((window, index) => <tr key={index}>
                  <th scope="row" title={window.id}>{roomName(window.room, window.level)} · {compass(window.bearing)}<small>{window.id}</small></th>
                  {columns.map((day) => <td key={day}>{hours(results[day]?.windows[index]?.hours)}</td>)}
                </tr>)}
              </tbody>
            </table>
            {table === 'windows' && !shown.windows.length && <p className="sun-note">No exterior glazing in this home.</p>}
          </div>
        </>}
        {LOCAL_CLIMATE && spec && hasLaInteriors(spec) && <ClimateSummary />}
      </div>
    </aside>
  </>
}

function ClimateSummary() {
  if (!LOCAL_CLIMATE) return null
  const { station, temperaturePeriod, sunshinePeriod, temperatureF, sunshinePercent } = LOCAL_CLIMATE
  return <details className="sun-location">
    <summary>Local climate · {station}</summary>
    <p className="sun-note">NOAA monthly records. Mean temperature {temperaturePeriod}. Possible sunshine {sunshinePeriod}.</p>
    <div className="sun-table">
      <table>
        <thead><tr><th scope="col">Month</th><th scope="col">Mean °F</th><th scope="col">Sunshine</th></tr></thead>
        <tbody>{temperatureF.map((temperature, i) => <tr key={i}>
          <th scope="row">{monthLabel.format(Date.UTC(2020, i, 1))}</th>
          <td>{temperature.toFixed(1)}</td><td>{sunshinePercent[i]}%</td>
        </tr>)}</tbody>
      </table>
    </div>
  </details>
}

function StudyOverlay({ engine, mode, level, day, date, settings, yaw, hour, selected }: {
  engine: Engine; mode: NavMode; level: string; day?: DaySun; date: string; settings: StudySettings; yaw: number; hour: number; selected: string | null
}) {
  const svg = useRef<SVGSVGElement>(null)
  const paths = useMemo(() => mode === 'orbit' ? sunDiagram(date, settings.site, yaw) : [], [mode, date, settings.site, yaw])
  const rooms = useMemo(() => mode === 'plan' ? day?.rooms.filter(({ room }) => room.level === level) ?? [] : [], [day, level, mode])
  const marker = useMemo(() => solarPosition(civilInstant(date, hour * 60, settings.site.timeZone), settings.site), [date, hour, settings.site])
  const bounds = engine.home?.bounds
  useEffect(() => {
    const layer = svg.current
    if (!layer || !bounds) return
    const pathElements = Array.from(layer.querySelectorAll('path'))
    const roomElements = Array.from(layer.querySelectorAll('polygon'))
    const dot = layer.querySelector('circle')
    const timeLabels = Array.from(layer.querySelectorAll('text'))
    const centerX = (bounds.min.x + bounds.max.x) / 2
    const centerZ = (bounds.min.z + bounds.max.z) / 2
    const radius = diagramRadius(bounds)
    const fromSun = ([x, y, z]: SunPoint) => [centerX + x * radius, bounds.min.y + 0.2 + y * radius, centerZ + z * radius] as const
    const worldPaths = paths.map(({ points }) => points.map(fromSun))
    const timePoints = paths.filter(({ hour, points }) => hour !== undefined && points.length > 1)
      .map(({ points }) => fromSun(points[points.length - 1]))
    const worldRooms = rooms.map(({ room }) => room.poly.map(([x, z]) => [x, room.floorY + 0.035, z] as const))
    const sunLocation = fromSun(sunVector(marker, yaw))
    const projection = new Matrix4(), lastProjection = new Matrix4().makeScale(0, 0, 0)
    const vector = new Vector4()
    let width = 0, height = 0, frame = 0

    function project([x, y, z]: readonly [number, number, number]) {
      vector.set(x, y, z, 1).applyMatrix4(projection)
      if (vector.w <= 0 || Math.abs(vector.z) > vector.w) return null
      return [((vector.x / vector.w + 1) * width / 2).toFixed(1), ((1 - vector.y / vector.w) * height / 2).toFixed(1)]
    }
    function draw() {
      frame = requestAnimationFrame(draw)
      if (!layer) return
      projection.multiplyMatrices(engine.camera.projectionMatrix, engine.camera.matrixWorldInverse)
      const w = layer.clientWidth, h = layer.clientHeight
      if (projection.equals(lastProjection) && w === width && h === height) return
      width = w
      height = h
      lastProjection.copy(projection)
      worldPaths.forEach((points, index) => {
        let pen = 'M'
        const commands = points.map((point) => {
          const p = project(point)
          if (!p) { pen = 'M'; return '' }
          const command = pen + p.join(' ')
          pen = 'L'
          return command
        })
        pathElements[index].setAttribute('d', commands.join(' '))
      })
      worldRooms.forEach((points, index) => {
        const projected = points.map(project)
        roomElements[index].setAttribute('points', projected.every(Boolean) ? projected.join(' ') : '')
      })
      timePoints.forEach((point, index) => {
        const p = project(point)
        const text = timeLabels[index]
        text.setAttribute('visibility', p ? 'visible' : 'hidden')
        if (p) { text.setAttribute('x', p[0]); text.setAttribute('y', p[1]) }
      })
      if (dot) {
        const p = marker.elevation >= 0 && project(sunLocation)
        dot.setAttribute('visibility', p ? 'visible' : 'hidden')
        if (p) { dot.setAttribute('cx', p[0]); dot.setAttribute('cy', p[1]) }
      }
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [engine, paths, rooms, bounds, marker, yaw])

  if (mode === 'walk') return null
  return <svg className={`sun-overlay sun-overlay-${mode}`} ref={svg} aria-hidden="true">
    {paths.map(({ color, dashed }, i) => <path key={i} stroke={color} strokeDasharray={dashed ? '4 6' : undefined} />)}
    {paths.filter(({ hour, points }) => hour !== undefined && points.length > 1).map(({ hour }) =>
      <text key={hour} dy="-6" textAnchor="middle">{hour! % 12 || 12}{hour! < 12 ? 'am' : 'pm'}</text>)}
    {mode === 'orbit' && <circle r={5} fill={selectedDayColor} stroke="#3a2515" strokeWidth={1} />}
    {rooms.map(({ room, mean }) => <polygon key={roomKey(room)} fill={heatColor(mean)}
      className={selected === roomKey(room) ? 'sun-room-selected' : undefined} />)}
  </svg>
}
