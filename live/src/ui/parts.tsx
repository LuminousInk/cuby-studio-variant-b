import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { motion, useIsPresent, useReducedMotion } from 'motion/react'
import type { Finishes, HomeSpec } from '../model/spec'
import { HOMES } from '../model/homes'
import { formatHour, HOUR_MAX, HOUR_MIN } from '../engine/sky'
import { LOOKS, type Look } from '../engine/looks'
import { FINISH_TITLES, finishLabel, finishSwatch, OPTIONS } from './state'
import { CubyMark, IconClose, IconNext, IconPlay } from './icons'
import { homePoster, posterLayout } from './LoadingScene'
import { fade, PanelSurface, Selection, spring } from './motion'

/** hour setter shared by the floating time card and the Design drawer: live drags commit=false, releases commit=true */
export type HourFn = (hour: number, commit: boolean) => void

const STEP = 1 / 12 // 5-minute steps

/** slider + formatted time + preset chips; the drag drives the engine live, React state commits on release */
export function TimeControl({ hour, golden, onHour }: { hour: number; golden: number; onHour: HourFn }) {
  const selectionId = useId()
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
        aria-valuetext={formatHour(shown)} data-panel-focus
        onPointerUp={commit} onPointerCancel={commit} onKeyUp={commit} onBlur={commit}
      />
      <div className="tod-chips">
        {chips.map(([label, h]) => {
          const selected = Math.abs(shown - h) < STEP / 2
          return <button key={label} aria-pressed={selected} onClick={() => { setLive(null); onHour(h, true) }}>
            {selected && <Selection id={selectionId} />}<span>{label}</span>
          </button>
        })}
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
  const lookSelectionId = useId()
  return (
    <PanelSurface id="design-panel" className="drawer glass" label="Design">
      <div className="drawer-head"><span>Design · {home.name}</span><button onClick={onClose} aria-label="Close design" data-panel-focus><IconClose /></button></div>
      <div className="drawer-body">
        <div className="group">
          <div className="group-title">Light</div>
          <TimeControl hour={hour} golden={golden} onHour={onHour} />
        </div>
        <div className="group">
          <div id="design-look" className="group-title">Look</div>
          <div className="tod-chips look-chips" role="group" aria-labelledby="design-look">
            {LOOKS.map((value) => (
              <button key={value} aria-pressed={look === value} onClick={() => onLook(value)}>
                {look === value && <Selection id={lookSelectionId} />}<span>{value}</span>
              </button>
            ))}
          </div>
        </div>
        {home.finishOptions.map((k) => (
          <div className="group" key={k}>
            <div className="group-title">{FINISH_TITLES[k]} <em>{finishLabel(k, finishes[k] as string)}</em></div>
            <div className="swatches">
              {OPTIONS[k].map((v) => (
                <button key={v} title={finishLabel(k, v)} aria-label={finishLabel(k, v)} aria-pressed={finishes[k] === v} className={`sw ${finishes[k] === v ? 'on' : ''} ${k === 'interior' ? 'wide' : ''}`} onClick={() => onSetFinish(k, v)}>
                  <i style={{ background: finishSwatch(k, v) }} />
                  {k === 'interior' && <span>{finishLabel(k, v)}</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </PanelSurface>
  )
}

const collections = [...new Set(HOMES.map((h) => h.collection))]
const showFilters = collections.length > 1

export function Collection({ current, intro, onPick, onClose, onTour }: {
  current: string; intro: boolean; onPick: (id: string) => void; onClose: () => void; onTour?: () => void
}) {
  const [filter, setFilter] = useState('All')
  const dialog = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const present = useIsPresent()
  const reduced = useReducedMotion()
  const list = filter === 'All' ? HOMES : HOMES.filter((h) => h.collection === filter)

  useLayoutEffect(() => { title.current?.focus({ preventScroll: true }) }, [])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    }
    if (event.key !== 'Tab') return
    const buttons = dialog.current?.querySelectorAll('button')
    if (!buttons?.length) return
    const first = buttons[0], last = buttons[buttons.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === title.current)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <motion.div ref={dialog} className="collection" id="collection" role="dialog" aria-modal="true"
      aria-labelledby="collection-title" inert={!present} onKeyDown={onKeyDown} layoutScroll
      initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={reduced ? { duration: 0 } : fade}>
      <div className="col-head">
        <div>
          <div className="col-brand"><CubyMark size={17} /> CUBY HOMES</div>
          <h2 id="collection-title" ref={title} tabIndex={-1}>
            {intro ? 'Choose a home to explore' : showFilters ? 'Home collection' : collections[0]}
          </h2>
          {intro && onTour && <button className="tour-launch collection-tour" onClick={onTour}>
            <IconPlay size={16} /> Tour {HOMES.find((home) => home.id === current)?.name}
          </button>}
        </div>
        <button className="col-close glass" onClick={onClose} aria-label="Close collection"><IconClose /></button>
      </div>
      {showFilters && <div className="filters" role="group" aria-label="Filter homes">
        {['All', ...collections].map((g) => (
          <button key={g} aria-pressed={filter === g} onClick={() => setFilter(g)}>
            {filter === g && <Selection id="collection-filter" />}<span>{g}</span>
          </button>
        ))}
      </div>}
      <div className="grid">
        {list.map((h, i) => (
          <motion.button key={h.id} className="home-card" aria-current={h.id === current ? 'true' : undefined} onClick={() => onPick(h.id)}
            initial={reduced ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
            transition={{ ...spring, delay: reduced ? 0 : i * 0.045 }}>
            <div className="thumb">
              <motion.img src={homePoster(h.id)} alt="" draggable={false}
                layoutId={reduced ? undefined : posterLayout(h.id)} transition={{ layout: spring }} />
              {h.id === current && <span className="badge glass">Viewing</span>}
            </div>
            <div className="hc-body">
              {showFilters && <div className="hc-kicker">{h.collection}</div>}
              <div className="hc-title">{h.name}</div>
              <div className="hc-facts">{h.facts.beds} bed · {h.facts.baths} bath · {h.facts.sqft.toLocaleString()} sq ft</div>
              <span className="hc-arrow" aria-hidden><IconNext size={19} /></span>
            </div>
          </motion.button>
        ))}
      </div>
    </motion.div>
  )
}
