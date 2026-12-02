import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CubyMark, IconClose, IconNext, IconOrbit, IconPrev, IconZoom } from './icons'
import { PhotoSphere } from './PhotoSphere'
import { RenderZoom } from './RenderZoom'
import { hasPhotoTour, presentationHomes } from './presentationData'
import type { PhotoPose, PhotoStation, RenderShot } from './presentationData'
import type { ViewSpec } from '../model/spec'
import { focusAfterRender } from './motion'
import './presentation.css'

type Category = 'All renders' | RenderShot['category']
type Screen = { type: 'gallery' } | { type: 'render'; id: string } | { type: 'tour'; homeId: string; from?: string }
const categories: Category[] = ['All renders', 'Exteriors', 'Interiors']
const shots = presentationHomes.flatMap((home) => home.shots)

export function Presentation({ initialTour, onClose, onExplore }: {
  initialTour?: string
  onClose: () => void
  onExplore: (homeId: string, view: ViewSpec, pose: PhotoPose) => void
}) {
  const [screen, setScreen] = useState<Screen>(() => initialTour ? { type: 'tour', homeId: initialTour } : { type: 'gallery' })
  const [category, setCategory] = useState<Category>('All renders')
  const [homeFilter, setHomeFilter] = useState('')
  const [stop, setStop] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const gallery = useRef<HTMLDivElement>(null)
  const galleryScroll = useRef(0)
  const galleryTrigger = useRef('')
  const tourReturn = useRef<HTMLButtonElement>(null)
  const returningFromTour = useRef(false)
  const visibleShots = shots.filter((shot) => (!homeFilter || shot.homeId === homeFilter)
    && (category === 'All renders' || shot.category === category))
  const shot = screen.type === 'render' ? shots.find(({ id }) => id === screen.id) : undefined
  const shotIndex = shot ? visibleShots.indexOf(shot) : -1
  const tour = screen.type === 'tour' ? presentationHomes.find(({ id }) => id === screen.homeId) : undefined
  const tourId = tour?.id
  const [stations, setStations] = useState<{ id: string; stops: PhotoStation[] }>()
  useEffect(() => {
    if (!tourId) return
    let current = true
    void import('./presentationTours').then(({ loadPhotoStations }) => loadPhotoStations(tourId)).then((stops) => {
      if (current) setStations({ id: tourId, stops })
    }).catch(() => { if (current) setStations({ id: tourId, stops: [] }) })
    return () => { current = false }
  }, [tourId])
  const tourStations = stations?.id === tourId ? stations : undefined

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  useLayoutEffect(() => {
    if (screen.type === 'gallery' && gallery.current) {
      gallery.current.scrollTop = galleryScroll.current
      const last = [...gallery.current.querySelectorAll<HTMLButtonElement>('[data-shot]')]
        .find((button) => button.dataset.shot === galleryTrigger.current)
      if (last) { focusAfterRender(last); return }
    }
    if (screen.type === 'render' && returningFromTour.current) {
      returningFromTour.current = false
      focusAfterRender(tourReturn.current)
    } else focusAfterRender(title.current)
  }, [screen.type])

  function openRender(id: string) {
    galleryScroll.current = gallery.current?.scrollTop ?? 0
    galleryTrigger.current = id
    setScreen({ type: 'render', id })
  }

  function back() {
    if (screen.type === 'render') setScreen({ type: 'gallery' })
    else if (screen.type === 'tour' && screen.from) {
      returningFromTour.current = true
      setScreen({ type: 'render', id: screen.from })
    } else onClose()
  }

  function openTour(shot: RenderShot) {
    setStop(0)
    setScreen({ type: 'tour', homeId: shot.homeId, from: shot.id })
  }

  function step(direction: number) {
    const next = visibleShots[shotIndex + direction]
    if (next) setScreen({ type: 'render', id: next.id })
  }

  return (
    <dialog ref={dialog} className="presentation" aria-labelledby="presentation-title" onCancel={(event) => {
      event.preventDefault()
      back()
    }}>
      {screen.type === 'gallery' && <div ref={gallery} className="presentation-gallery">
        <div className="presentation-gallery-content">
          <header className="presentation-masthead">
            <span><CubyMark size={19} /> CUBY STUDIO</span>
            <button className="presentation-icon" onClick={onClose} aria-label="Close gallery"><IconClose /></button>
          </header>
          <h2 id="presentation-title" ref={title} tabIndex={-1}>Render gallery</h2>
          <div className="presentation-filters">
            <div role="group" aria-label="Filter by render type">
              {categories.map((item) => <button key={item} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
            </div>
            <select value={homeFilter} onChange={(event) => setHomeFilter(event.target.value)} aria-label="Filter by home">
              <option value="">All homes</option>
              {presentationHomes.map((home) => <option key={home.id} value={home.id}>{home.name}</option>)}
            </select>
          </div>
          {visibleShots.length ? <div className="presentation-grid" data-featured={visibleShots.length >= 3 && category !== 'Interiors' && !homeFilter}>
            {visibleShots.map((item) => (
              <button type="button" key={item.id} className="presentation-tile" data-shot={item.id} onClick={() => openRender(item.id)}>
                <img src={item.src} alt="" loading="lazy" decoding="async" draggable={false} />
                <span className="presentation-tile-label">
                  <span><span>{item.label}</span><strong>{item.homeName}</strong></span>
                  <span className="presentation-expand"><IconZoom size={18} /></span>
                </span>
              </button>
            ))}
          </div> : <div className="presentation-empty" role="status">
            No renders match these filters.
            <button onClick={() => { setHomeFilter(''); setCategory('All renders') }}>Clear filters</button>
          </div>}
        </div>
      </div>}
      {shot && <div className="presentation-view presentation-render">
        <header className="presentation-view-header">
          <button className="presentation-back" onClick={back}><IconPrev size={18} /><span>Gallery</span></button>
          <h2 id="presentation-title" ref={title} tabIndex={-1}>{shot.homeName}<span>{shot.label}</span></h2>
          <button className="presentation-icon" aria-label="Close gallery" onClick={onClose}><IconClose /></button>
        </header>
        <RenderZoom key={shot.id} shot={shot} />
        <div className="presentation-render-footer">
          <div className="presentation-stepper" role="group" aria-label="Gallery navigation">
            <button aria-label="Previous render" disabled={shotIndex <= 0} onClick={() => step(-1)}><IconPrev size={19} /></button>
            <span>{shotIndex + 1} / {visibleShots.length}</span>
            <button aria-label="Next render" disabled={shotIndex >= visibleShots.length - 1} onClick={() => step(1)}><IconNext size={19} /></button>
          </div>
          <button ref={tourReturn} disabled={!hasPhotoTour(shot.homeId)} className="presentation-primary" onClick={() => openTour(shot)}><IconOrbit size={19} /> 360° tour</button>
        </div>
      </div>}
      {tour && screen.type === 'tour' && <div className="presentation-view presentation-tour">
        <header className="presentation-view-header">
          {screen.from ? <button className="presentation-back" onClick={back}><IconPrev size={18} /><span>Render</span></button> : <span />}
          <h2 id="presentation-title" ref={title} tabIndex={-1}>{tour.name}<span>360° photo tour</span></h2>
          <button className="presentation-icon" aria-label="Close photo tour" onClick={onClose}><IconClose /></button>
        </header>
        {tourStations?.stops.length
          ? <PhotoSphere stops={tourStations.stops} index={stop} onStop={setStop}
            onExplore={(pose) => onExplore(tour.id, tourStations.stops[stop].view, pose)} />
          : <p className="presentation-empty" role="status">{tourStations ? 'This photo tour is unavailable.' : 'Loading photo tour…'}</p>}
      </div>}
    </dialog>
  )
}
