import { useMemo, useState } from 'react'
import type { Finishes, HomeSpec } from '../model/spec'
import { HOMES } from '../model/homes'
import { formatHour, HOUR_MAX, HOUR_MIN } from '../engine/sky'
import { LOOKS, type Look } from '../engine/looks'
import { FINISH_TITLES, finishLabel, finishSwatch, OPTIONS } from './state'
import { IconClose, IconPlay } from './icons'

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

export function DesignDrawer({ home, finishes, hour, golden, look, onSetFinish, onHour, onLook, onClose }: {
  home: HomeSpec
  finishes: Finishes
  hour: number
  golden: number
  look: Look
  onSetFinish: (k: keyof Finishes, v: string) => void
  onHour: HourFn
  onLook: (look: Look) => void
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
        <div className="group">
          <div id="design-look" className="group-title">Look</div>
          <div className="tod-chips look-chips" role="group" aria-labelledby="design-look">
            {LOOKS.map((value) => (
              <button key={value} className={look === value ? 'on' : ''} aria-pressed={look === value} onClick={() => onLook(value)}>{value}</button>
            ))}
          </div>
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

export function Collection({ current, intro, onPick, onClose, onTour }: {
  current: string; intro: boolean; onPick: (id: string) => void; onClose: () => void; onTour?: () => void
}) {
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
          {intro && onTour && <button className="tour-launch collection-tour" onClick={onTour}>
            <IconPlay size={16} /> Tour {HOMES.find((home) => home.id === current)?.name}
          </button>}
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
