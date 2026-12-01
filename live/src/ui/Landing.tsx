import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react'
import type { HomeSpec } from '../model/spec'
import { CubyMark, IconNext } from './icons'
import './landing.css'

// Each WebP stacks two 16:9 captures vertically. The focal points keep the
// architecture in frame when the viewport crops the sides of a capture.
const landingRenders: Record<string, { line: string; focus: [number, number] }> = {
  'woodland-modern': { line: 'Canyon living above the Pacific.', focus: [51, 43] },
  aspen: { line: 'A hillside retreat above the canyon.', focus: [60, 56] },
  'modern-farmhouse': { line: 'White gables and a deep front porch.', focus: [48, 58] },
  ...(import.meta.env.CUBY_PUBLIC === '1' ? {} : { 'la-rebuild': { line: 'A new beginning in the Palisades.', focus: [56, 53] } }),
  'desert-694': { line: 'Open living under one long roof.', focus: [47, 56] },
  'desert-1118': { line: 'Travertine, cedar and shaded terraces.', focus: [46, 52] },
}

export const hasLandingRenders = (id: string) => Object.hasOwn(landingRenders, id)
const renderSource = (id: string) => `./assets/landing/${id}.webp`

export function Landing({ home, entering, progress, onDisplayed, onPointer, onStep, onExplore }: {
  home: HomeSpec
  entering: boolean
  progress: { p: number; label: string } | null
  onDisplayed: (id: string) => void
  onPointer: (held: boolean) => void
  onStep: (step: number) => void
  onExplore: (id: string) => void
}) {
  const { id: requestedId, name: requestedName } = home
  const [displayed, setDisplayed] = useState({ id: requestedId, name: requestedName })
  const initialImage = useRef<HTMLImageElement>(null)
  const start = useRef<{ id: number; x: number; y: number } | null>(null)
  const present = useIsPresent()
  const reduced = useReducedMotion()

  const { id, name } = displayed
  useEffect(() => {
    const image = initialImage.current
    if (!image) return
    let current = true
    const show = () => { if (current) onDisplayed(id) }
    void image.decode().then(show, show)
    return () => { current = false }
  }, [id, onDisplayed])

  useEffect(() => {
    if (requestedId === id) return
    const image = new Image()
    let current = true
    const show = () => { if (current) setDisplayed({ id: requestedId, name: requestedName }) }
    image.src = renderSource(requestedId)
    void image.decode().then(show, show)
    return () => { current = false }
  }, [id, requestedId, requestedName])

  function finishGesture(event: PointerEvent<HTMLButtonElement>) {
    const origin = start.current
    if (!origin || origin.id !== event.pointerId) return
    start.current = null
    onPointer(false)
    if (entering) return
    const x = event.clientX - origin.x
    const y = event.clientY - origin.y
    if (Math.abs(x) >= 42 && Math.abs(x) > Math.abs(y) * 1.2) onStep(x < 0 ? 1 : -1)
    else if (Math.hypot(x, y) <= 12) onExplore(id)
  }

  function cancelGesture(event: PointerEvent<HTMLButtonElement>) {
    if (start.current?.id !== event.pointerId) return
    start.current = null
    onPointer(false)
  }

  const percent = Math.min(99, Math.round((progress?.p ?? 0) * 100))
  const { line, focus } = landingRenders[id]
  return (
    <motion.main className="landing" aria-label="Cuby homes" inert={!present} initial={false}
      exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.65, ease: 'easeInOut' } }}>
      <div className="landing-media" aria-hidden="true">
        <AnimatePresence initial={false}>
          <motion.div key={id} className="landing-frames" initial={{ opacity: reduced ? 1 : 0 }}
            animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.7, ease: 'easeInOut' }}>
            {focus.map((position, i) => (
              <div key={i} className={`landing-shot${i ? ' landing-shot-alt' : ''}`} style={{ '--focus': `${position}%` } as CSSProperties}>
                <div className="landing-drift">
                  <img ref={i === 0 ? initialImage : undefined} src={renderSource(id)} alt="" draggable={false} fetchPriority={i ? undefined : 'high'} />
                </div>
              </div>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="landing-shade" aria-hidden="true" />
      <div className="landing-brand"><CubyMark size={25} /> CUBY</div>
      <div className="landing-copy">
        <div aria-live="polite" aria-atomic="true">
          <h1>{name}</h1>
          <p>{line}</p>
        </div>
        {progress ? (
          <div className="landing-progress glass">
            <div className="loading-meta">
              <span className="loading-label" role="status">{progress.label}</span>
              <span aria-hidden="true">{percent}%</span>
            </div>
            <div className="loading-bar" role="progressbar" aria-label={`Loading ${name}`} aria-valuenow={percent}>
              <i style={{ transform: `scaleX(${percent / 100})` }} />
            </div>
          </div>
        ) : <span className="landing-cta" aria-hidden="true">Explore <IconNext size={19} /></span>}
      </div>
      <span className="landing-sr" id="landing-navigation">Swipe or use the left and right arrow keys to browse homes.</span>
      <button className="landing-action" type="button" aria-label={`Explore ${name}`} aria-describedby="landing-navigation"
        aria-disabled={entering} onClick={(event) => {
          // Keyboard and assistive activation also use the native button.
          if (!entering && event.detail === 0) onExplore(id)
        }} onPointerDown={(event) => {
          if (entering || !event.isPrimary || event.button !== 0) return
          onPointer(true)
          start.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }} onPointerUp={finishGesture} onPointerCancel={cancelGesture} onLostPointerCapture={cancelGesture} onKeyDown={(event) => {
          if (entering || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
          event.preventDefault()
          onStep(event.key === 'ArrowRight' ? 1 : -1)
        }} />
    </motion.main>
  )
}
