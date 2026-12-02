import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { LayoutGroup, motion, useIsPresent, useReducedMotion } from 'motion/react'
import type { HomeCard } from '../model/homes'
import { isCustomHome } from '../model/homes/overrides'
import { formatHour, HOUR_MAX, HOUR_MIN } from '../engine/sky'
import { SKY_MODES, type SkyMode } from '../engine/weather'
import { CubyMark, IconClose, IconNext, IconPlan } from './icons'
import { homePoster, posterLayout } from './LoadingScene'
import { duration, fade, focusAfterRender, handoff, panelTransition, Selection } from './motion'
import { Thumbnail } from './Thumbnail'

/** hour setter shared by the floating time card and the Design drawer: live drags commit=false, releases commit=true */
export type HourFn = (hour: number, commit: boolean) => void

const STEP = 1 / 12 // 5-minute steps

/** The slider follows the pointer locally while the engine applies live lighting updates. */
export function TimeControl({ hour, golden, onHour }: { hour: number; golden: number; onHour: HourFn }) {
  const selectionId = useId()
  const [live, setLive] = useState<number | null>(null)
  const pending = useRef<number | null>(null)
  const shown = live ?? hour
  useLayoutEffect(() => { if (pending.current === null) setLive(null) }, [hour])
  const commit = () => {
    const value = pending.current
    if (value === null) return
    pending.current = null
    if (value === hour) setLive(null)
    onHour(value, true)
  }
  const chips: [string, number][] = [['Morning', 8.5], ['Midday', 12.5], ['Golden hour', golden], ['Night', 21.75]]
  return (
    <div className="tod">
      <div className="tod-time">{formatHour(shown)}</div>
      <input
        className="tod-slider" type="range" min={HOUR_MIN} max={HOUR_MAX} step={STEP} value={shown} aria-label="Time of day"
        onChange={(e) => { const h = Number(e.target.value); pending.current = h; setLive(h); onHour(h, false) }}
        aria-valuetext={formatHour(shown)} data-panel-focus
        onPointerUp={commit} onPointerCancel={commit} onKeyUp={commit} onBlur={commit}
      />
      <LayoutGroup><div className="tod-chips">
        {chips.map(([label, h]) => {
          const selected = Math.abs(shown - h) < STEP / 2
          return <button key={label} aria-pressed={selected} onClick={() => { pending.current = null; setLive(h === hour ? null : h); onHour(h, true) }}>
            {selected && <Selection id={selectionId} />}<span>{label}</span>
          </button>
        })}
      </div></LayoutGroup>
    </div>
  )
}

export function SkyControl({ sky, onSky }: { sky: SkyMode; onSky: (sky: SkyMode) => void }) {
  const labelId = useId()
  const selectionId = useId()
  return (
    <div className="sky-control">
      <h3 className="group-title" id={labelId}>Sky</h3>
      <LayoutGroup><div className="tod-chips look-chips" role="group" aria-labelledby={labelId}>
        {SKY_MODES.map((mode) => (
          <button key={mode} aria-pressed={mode === sky} onClick={() => onSky(mode)}>
            {mode === sky && <Selection id={selectionId} />}<span>{mode}</span>
          </button>
        ))}
      </div></LayoutGroup>
    </div>
  )
}

export function Collection({ homes, current, onPick, onClose, onGallery }: {
  homes: HomeCard[]; current: string; onPick: (id: string) => void; onClose: () => void
  onGallery: (trigger: HTMLElement) => void
}) {
  const [filter, setFilter] = useState('All')
  const dialog = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const present = useIsPresent()
  const reduced = useReducedMotion()
  const collections = [...new Set(homes.map((h) => h.collection))]
  const showFilters = collections.length > 1
  const list = filter === 'All' ? homes : homes.filter((h) => h.collection === filter)

  useLayoutEffect(() => { focusAfterRender(title.current) }, [])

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
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: handoff }}
      transition={fade}>
      <div className="col-head">
        <div>
          <div className="col-brand"><CubyMark size={17} /> CUBY HOMES</div>
          <h2 id="collection-title" ref={title} tabIndex={-1}>
            {showFilters ? 'Home collection' : collections[0]}
          </h2>
          <button className="tour-launch collection-gallery" aria-haspopup="dialog" onClick={(event) => onGallery(event.currentTarget)}>Render gallery</button>
        </div>
        <button className="col-close glass" onClick={onClose} aria-label="Close collection"><IconClose /></button>
      </div>
      {showFilters && <LayoutGroup><div className="filters" role="group" aria-label="Filter homes">
        {['All', ...collections].map((g) => (
          <button key={g} aria-pressed={filter === g} onClick={() => setFilter(g)}>
            {filter === g && <Selection id="collection-filter" />}<span>{g}</span>
          </button>
        ))}
      </div></LayoutGroup>}
      <div className="grid">
        {list.map((h, i) => (
          <motion.button key={h.id} className="home-card" aria-current={h.id === current ? 'true' : undefined} onClick={() => onPick(h.id)}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ ...panelTransition, delay: reduced ? 0 : Math.min(i, 3) * duration.stagger / 1000 }}>
            <div className="thumb">
              {isCustomHome(h.id) ? <div className="custom-home-thumb" aria-hidden="true"><IconPlan size={46} /></div> : <Thumbnail src={homePoster(h.id)} alt="" draggable={false} loading={h.id === current ? 'eager' : 'lazy'}
                layoutId={reduced ? undefined : posterLayout(h.id)} transition={{ layout: handoff }} />}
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
