import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { preload } from 'react-dom'
import { animate, AnimatePresence, motion, useIsPresent, useMotionValue, useReducedMotion } from 'motion/react'
import type { HomeCard } from '../model/homes'
import { CubyMark, IconNext } from './icons'
import { LoadingProgress } from './LoadingScene'
import { ease } from './motion'
import './landing.css'

// Landscape focal points and inline WebP placeholders for portrait.
const landingRenders: Record<string, readonly [focus: number, portraitPreview: string]> = {
  'woodland-modern': [51, 'UklGRlYAAABXRUJQVlA4IEoAAADQAQCdASoJABAAAoBGJbACdADcdD7AAAD+zeWzqQiA+3lJaHt3ZU93cwbqh+X6E6iDDPd/264sw9Hq1xYnreMq+ivOsjHj60AAAA=='],
  aspen: [54, 'UklGRlYAAABXRUJQVlA4IEoAAADwAQCdASoJABAAAoBGJaACdGuAAjv/duAA/qNq5IxY7Wu4qQEVPzIz3hYTYXLRi/A6dEp7b/VHtHsX3Qc4QfwZLx0nm8VDVcqCAA=='],
  'modern-farmhouse': [56, 'UklGRlwAAABXRUJQVlA4IFAAAADwAQCdASoJABAAAoBGJbACdGuAAoTLkMAA/qwzfW4dsj3WltrMlUmuWNCpHFBlELerHXXH8S23P3snC6HpAB/rTPEH/inc/n0cgSSfhnDQAA=='],
  ...(import.meta.env.CUBY_PUBLIC === '1' ? {} : { 'la-rebuild': [56, 'UklGRlQAAABXRUJQVlA4IEgAAAAQAgCdASoJABAAAoBGJbACdEf/gbgFJ8coAP68iefaqTQ00nRRL7M5QFY0wxdlmdWAEGhP91YskvuPN79FfHHrqzzAr8ctAAA='] }),
  'desert-694': [49, 'UklGRlQAAABXRUJQVlA4IEgAAADwAQCdASoJABAAAoBGJbACdAEOzBwFyCAA/uw3gOgpYmbC86ZTti8snJ1Plm7wOMyDCo/+7KqkfxIF1chR378zlp+3CjnNcAA='],
  'desert-1118': [56, 'UklGRloAAABXRUJQVlA4IE4AAAAQAgCdASoJABAAAoBGJbACdEf/gbdGogEAAP7Q2f3xQS0PHtHJ+TmrZuDLT38WHttjVR8zRPBid/XYb4E9Ue2uBAv2gBN5sF5OAPugAAA='],
}

export const hasLandingRenders = (id: string) => Object.hasOwn(landingRenders, id)
const portraitMedia = '(orientation: portrait)'
const renderSource = (id: string, portrait = false) =>
  `./assets/landing/${id}-hero${portrait ? '-portrait' : ''}.webp`

export function preloadLandingPhoto(id: string) {
  const source = renderSource(id, matchMedia(portraitMedia).matches)
  preload(source, { as: 'image', fetchPriority: 'high' })
  // Start decoding during app startup so the first picture can reuse the decoded image.
  const image = new Image()
  image.fetchPriority = 'high'
  image.src = source
  void image.decode().catch(() => {})
}

export function Landing({ home, homes, entering, progress, onDisplayed, onPointer, onSelect, onExplore }: {
  home: HomeCard
  homes: readonly HomeCard[]
  entering: boolean
  progress: { p: number; label: string } | null
  onDisplayed: (id: string) => void
  onPointer: (held: boolean) => void
  onSelect: (id: string) => void
  onExplore: (id: string) => void
}) {
  const [displayed, setDisplayed] = useState(home)
  const [firstPhotoReady, setFirstPhotoReady] = useState(false)
  const firstImage = useRef<HTMLImageElement>(null)
  const gestureSurface = useRef<HTMLDivElement>(null)
  const gesture = useRef<{
    id: number; x: number; y: number; width: number; edge: number; lastX: number; lastTime: number; velocity: number
  }>(null)
  const x = useMotionValue(0)
  const present = useIsPresent()
  const reduced = useReducedMotion()
  const [focus, portraitPreview] = landingRenders[displayed.id]
  const index = homes.findIndex(({ id }) => id === displayed.id)
  const transition = { duration: reduced ? 0 : .28, ease: ease.out }

  useEffect(() => {
    const surface = gestureSurface.current
    if (!surface) return
    // Consume horizontal moves so Chromium doesn't treat the next tap as a fling stop.
    const claimSwipe = (event: TouchEvent) => {
      const drag = gesture.current
      if (!drag || !event.cancelable || event.touches.length !== 1) return
      const touch = event.touches[0]
      if (Math.abs(touch.clientX - drag.x) > Math.abs(touch.clientY - drag.y) * 1.2) event.preventDefault()
    }
    surface.addEventListener('touchmove', claimSwipe, { passive: false })
    return () => surface.removeEventListener('touchmove', claimSwipe)
  }, [])

  useEffect(() => {
    const image = firstImage.current
    if (!image) return
    let current = true
    const show = () => { if (current) setFirstPhotoReady(true) }
    void image.decode().then(show, show)
    return () => { current = false }
  }, [])

  useEffect(() => {
    if (firstPhotoReady) onDisplayed(displayed.id)
  }, [displayed.id, firstPhotoReady, onDisplayed])

  useEffect(() => {
    if (!firstPhotoReady || entering || home.id === displayed.id) return
    const media = matchMedia(portraitMedia)
    let pending: HTMLImageElement | undefined
    const prepare = () => {
      const image = new Image()
      pending = image
      image.fetchPriority = 'high'
      image.src = renderSource(home.id, media.matches)
      const show = () => { if (pending === image) setDisplayed(home) }
      void image.decode().then(show, show)
    }
    prepare()
    media.addEventListener('change', prepare)
    return () => {
      pending = undefined
      media.removeEventListener('change', prepare)
    }
  }, [displayed.id, entering, firstPhotoReady, home])

  function step(direction: number) {
    onSelect(homes[(index + direction + homes.length) % homes.length].id)
  }

  function resetGesture(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const drag = gesture.current
    if (!drag || drag.id !== event.pointerId) return
    gesture.current = null
    onPointer(false)
    const delta = event.clientX - drag.x
    const velocity = event.timeStamp - drag.lastTime < 85 ? drag.velocity : 0
    if (reduced) x.jump(0)
    else animate(x, 0, { type: 'spring', stiffness: 410, damping: 38, velocity: velocity * 140 })
    if (!commit || entering) return
    const projected = delta + velocity * 85
    if (Math.abs(delta) >= 20 && Math.abs(delta) > Math.abs(event.clientY - drag.y) * 1.2 &&
        (Math.abs(delta) >= drag.width * .19 || Math.abs(projected) >= drag.width * .22)) {
      step((Math.abs(delta) >= drag.width * .19 ? delta : projected) < 0 ? 1 : -1)
    }
  }

  return (
    <motion.main className="landing" aria-label="Cuby Studio" data-home={displayed.id}
      inert={!present} initial={false} exit={{ opacity: 0, transition }}
      onKeyDown={(event) => {
        if (entering || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
        event.preventDefault()
        step(event.key === 'ArrowRight' ? 1 : -1)
      }}>
      <div className="landing-media" aria-hidden="true">
        <motion.div className="landing-track" style={{ x }}>
          <AnimatePresence initial={false}>
            <picture key={displayed.id} className="landing-frame">
              <source media={portraitMedia} srcSet={renderSource(displayed.id, true)} />
              <motion.img className="landing-photo" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                exit={{ opacity: 0 }} transition={transition} draggable={false} alt=""
                ref={firstPhotoReady ? undefined : firstImage} src={renderSource(displayed.id)} fetchPriority="high"
                style={{ '--focus': `${focus}%`, '--portrait-preview': `url(data:image/webp;base64,${portraitPreview})` } as CSSProperties} />
            </picture>
          </AnimatePresence>
        </motion.div>
      </div>
      <div className="landing-shade" aria-hidden="true" />
      <div ref={gestureSurface} className="landing-gesture" aria-hidden="true" onPointerDown={(event) => {
        if (entering || !event.isPrimary || event.button !== 0) return
        onPointer(true)
        x.stop()
        const width = event.currentTarget.clientWidth
        gesture.current = {
          id: event.pointerId, x: event.clientX, y: event.clientY, width,
          edge: width * (matchMedia(portraitMedia).matches ? .04 : .075),
          lastX: event.clientX, lastTime: event.timeStamp, velocity: 0,
        }
        event.currentTarget.setPointerCapture(event.pointerId)
      }} onPointerMove={(event) => {
        const drag = gesture.current
        if (!drag || drag.id !== event.pointerId) return
        const delta = event.clientX - drag.x
        const elapsed = Math.max(1, event.timeStamp - drag.lastTime)
        drag.velocity = Math.max(-2, Math.min(2, (event.clientX - drag.lastX) / elapsed))
        drag.lastX = event.clientX
        drag.lastTime = event.timeStamp
        if (!reduced) x.set(Math.max(-drag.edge, Math.min(drag.edge, delta * .22)))
      }} onPointerUp={(event) => resetGesture(event, true)} onPointerCancel={(event) => resetGesture(event, false)}
        onLostPointerCapture={(event) => resetGesture(event, false)} />
      <header className="landing-brand">
        <CubyMark size={28} />
        <h1>Cuby Studio</h1>
        <p>Design your Cuby home in 3D</p>
      </header>
      <div className="landing-controls">
        <div className="landing-homes">
          <h2 aria-live="polite" aria-atomic="true">{displayed.name}</h2>
          <nav className="landing-picker" aria-label="Choose a home" aria-describedby="landing-navigation">
            <div className="landing-dots">
              {homes.map(({ id, name }) => (
                <button key={id} type="button" aria-label={name} aria-current={id === displayed.id ? 'true' : undefined}
                  disabled={entering} onClick={() => onSelect(id)}><span /></button>
              ))}
            </div>
            <span className="landing-hint" aria-hidden="true">Swipe</span>
            <span className="landing-sr" id="landing-navigation">Swipe or use the left and right arrow keys to browse homes.</span>
          </nav>
        </div>
        <div className="landing-cta">
          {progress ? <div className="landing-progress"><LoadingProgress name={displayed.name} progress={progress} /></div> : (
            <button className="landing-explore" type="button" disabled={entering} aria-label={`Explore ${displayed.name} in 3D`}
              onClick={() => onExplore(displayed.id)}>
              Explore <IconNext size={21} />
            </button>
          )}
        </div>
      </div>
    </motion.main>
  )
}
