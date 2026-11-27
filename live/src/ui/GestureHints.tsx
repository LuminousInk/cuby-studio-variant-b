import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { NavGesture, NavMode } from '../nav/Navigator'
import { IconOrbit, IconWalk, IconZoom } from './icons'
import { fade } from './motion'

const storageKey = 'cuby.gestures.v1'
const gestures: NavGesture[] = ['orbit', 'zoom', 'walk']

function readGestures(): Set<NavGesture> {
  try {
    const saved = localStorage.getItem(storageKey)?.split(',') ?? []
    return new Set(gestures.filter((gesture) => saved.includes(gesture)))
  } catch {
    return new Set()
  }
}

function gestureHint(mode: NavMode, touch: boolean, used: Set<NavGesture>) {
  if (mode === 'walk' && !used.has('walk')) {
    return { mode, label: touch ? 'Tap to walk · Drag from lower left' : 'Click the floor to walk', Icon: IconWalk, ghost: touch }
  }
  if (mode !== 'orbit') return null

  const orbit = !used.has('orbit')
  const zoom = !used.has('zoom')
  if (!orbit && !zoom) return null
  const zoomLabel = touch ? 'Pinch to zoom' : 'Scroll to zoom'
  const label = orbit && zoom ? `Drag to orbit · ${zoomLabel.toLowerCase()}` : orbit ? 'Drag to orbit' : zoomLabel
  return { mode, label, Icon: orbit ? IconOrbit : IconZoom, ghost: false }
}

export function useGestureHints(mode: NavMode, touch: boolean, available: boolean) {
  const [used, setUsed] = useState(readGestures)
  const [dismissed, setDismissed] = useState(false)
  const latest = useRef(used)
  const markUsed = useCallback((gesture: NavGesture) => {
    if (latest.current.has(gesture)) return
    const next = new Set([...latest.current, gesture])
    latest.current = next
    setUsed(next)
    try { localStorage.setItem(storageKey, [...next].join(',')) } catch { /* storage is optional in embeds */ }
  }, [])
  const hint = available && !dismissed ? gestureHint(mode, touch, used) : null
  const showing = hint !== null
  useLayoutEffect(() => {
    if (!available || dismissed) return
    const dismiss = () => setDismissed(true)
    const timer = showing ? window.setTimeout(dismiss, 5000) : undefined
    const inputs = ['pointerdown', 'wheel', 'keydown', 'click'] as const
    for (const type of inputs) window.addEventListener(type, dismiss, { capture: true, passive: true })
    return () => {
      window.clearTimeout(timer)
      for (const type of inputs) window.removeEventListener(type, dismiss, true)
    }
  }, [available, dismissed, showing])

  return { hint, markUsed }
}

export function GestureHints({ hint }: { hint: ReturnType<typeof gestureHint> }) {
  const reduced = useReducedMotion()
  const transition = reduced ? { duration: 0 } : fade
  return (
    <div className="hint" aria-live="polite">
      <AnimatePresence>
        {hint && (
          <motion.span key={hint.mode} className="glass hint-chip"
            initial={reduced ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }} transition={transition}>
            <hint.Icon size={16} /> {hint.label}
          </motion.span>
        )}
        {hint?.ghost && <motion.span key="joystick-ghost" className="joystick-ghost" aria-hidden
          initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transition} />}
      </AnimatePresence>
    </div>
  )
}
