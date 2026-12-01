import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { useIsPresent } from 'motion/react'
import type { Engine } from '../engine/Engine'
import { IconClose } from './icons'
import { PanelSurface } from './motion'

const heights = [28, 56, 90]
const names = ['Peek', 'Half', 'Full']
const storageKey = 'cuby-live:design-sheet-height'
let lastSnap = 1

function startingSnap() {
  try {
    const stored = names.indexOf(sessionStorage.getItem(storageKey) ?? '')
    if (stored >= 0) return stored
  } catch { /* Keep the in-memory snap when storage is unavailable. */ }
  return lastSnap
}

interface Drag {
  pointerId: number
  startY: number
  startHeight: number
  viewportHeight: number
  lastY: number
  lastTime: number
  velocity: number
}

export function DesignSheet({ homeName, screen, engine, onClose, children }: {
  homeName: string
  screen: string
  engine: Engine | null
  onClose: () => void
  children: ReactNode
}) {
  const surface = useRef<HTMLElement>(null)
  const present = useIsPresent()
  const [snap, setSnap] = useState(startingSnap)
  const drag = useRef<Drag>(null)
  const suppressClick = useRef(false)

  function selectSnap(index: number) {
    lastSnap = Math.max(0, Math.min(heights.length - 1, index))
    setSnap(lastSnap)
    try { sessionStorage.setItem(storageKey, names[lastSnap]) }
    catch { /* Storage can be unavailable inside an embed. */ }
  }

  useLayoutEffect(() => {
    const sheet = surface.current
    if (!sheet || !engine || !present) return
    const canvas = engine.canvas
    const frameScene = () => {
      if (!sheet.offsetWidth || !canvas.clientWidth || !canvas.clientHeight) {
        engine.setViewportOffset(0, 0)
        return
      }
      const side = getComputedStyle(sheet).getPropertyValue('--design-dock').trim() === 'side'
      // Centre the aim in the exposed rectangle while preserving walk lens shift and raycasting.
      engine.setViewportOffset(
        side ? sheet.offsetWidth / (2 * canvas.clientWidth) : 0,
        side ? 0 : sheet.offsetHeight / (2 * canvas.clientHeight),
      )
    }
    const observer = new ResizeObserver(frameScene)
    observer.observe(sheet)
    observer.observe(canvas)
    frameScene()
    return () => { observer.disconnect(); engine.setViewportOffset(0, 0) }
  }, [engine, present])

  useLayoutEffect(() => {
    const sheet = surface.current
    if (!sheet || !engine || !present || snap !== 1) return
    const collapse = () => {
      if (getComputedStyle(sheet).getPropertyValue('--design-dock').trim() === 'side') return false
      selectSnap(0)
      return true
    }
    engine.nav.onUnclaimedTap = collapse
    return () => { engine.nav.onUnclaimedTap = undefined }
  }, [engine, present, snap])

  function move(event: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current
    if (!gesture || event.pointerId !== gesture.pointerId) return
    const { clientY: y, timeStamp: time } = event
    if (Math.abs(gesture.startY - y) < 4 && !suppressClick.current) return
    suppressClick.current = true
    const height = gesture.startHeight + gesture.startY - y
    const min = heights[0] / 100 * gesture.viewportHeight
    const max = heights[2] / 100 * gesture.viewportHeight
    surface.current?.style.setProperty('--design-drag-height', `${Math.min(max, Math.max(min, height))}px`)
    gesture.velocity = (gesture.lastY - y) / Math.max(1, time - gesture.lastTime)
    gesture.lastY = y
    gesture.lastTime = time
  }

  function end(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const gesture = drag.current
    if (!gesture || event.pointerId !== gesture.pointerId) return
    drag.current = null
    const sheet = surface.current
    const height = sheet?.offsetHeight ?? gesture.startHeight
    sheet?.style.removeProperty('--design-drag-height')
    if (!commit || !suppressClick.current) return
    const velocity = event.timeStamp - gesture.lastTime < 100 ? gesture.velocity : 0
    const projected = (height + Math.max(-360, Math.min(360, velocity * 200))) / gesture.viewportHeight * 100
    let next = heights.reduce((nearest, value, i) =>
      Math.abs(value - projected) < Math.abs(heights[nearest] - projected) ? i : nearest, snap)
    if (Math.abs(velocity) > 0.5 && next === snap) next += Math.sign(velocity)
    selectSnap(next)
  }

  return <PanelSurface id="design-panel" className={`drawer configurator glass config-screen-${screen}`} label="Home configurator"
    surfaceRef={surface} style={{ '--design-snap-height': `${heights[snap]}dvh` } as CSSProperties}>
    <header className="config-head">
      <h2>{homeName}</h2>
      <button className="design-grip" type="button" role="slider" aria-label="Design sheet height" aria-orientation="vertical"
        aria-valuemin={0} aria-valuemax={2} aria-valuenow={snap} aria-valuetext={names[snap]}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || !surface.current) return
          suppressClick.current = false
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = {
            pointerId: event.pointerId, startY: event.clientY, startHeight: surface.current.offsetHeight,
            viewportHeight: document.documentElement.clientHeight, lastY: event.clientY, lastTime: event.timeStamp, velocity: 0,
          }
        }}
        onPointerMove={move} onPointerUp={(event) => end(event, true)}
        onPointerCancel={(event) => end(event, false)} onLostPointerCapture={(event) => end(event, false)}
        onClick={(event) => {
          if (suppressClick.current && event.detail) { suppressClick.current = false; return }
          selectSnap((snap + 1) % heights.length)
        }}
        onKeyDown={(event) => {
          switch (event.key) {
            case 'ArrowUp': case 'ArrowRight': selectSnap(snap + 1); break
            case 'ArrowDown': case 'ArrowLeft': selectSnap(snap - 1); break
            case 'Home': selectSnap(0); break
            case 'End': selectSnap(2); break
            default: return
          }
          event.preventDefault()
        }} />
      <button type="button" className="config-close" onClick={onClose} aria-label="Close design" data-panel-focus><IconClose /></button>
    </header>
    {children}
  </PanelSurface>
}
