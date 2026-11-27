import { useCallback, useRef, useState } from 'react'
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

export function useGestureHints() {
  const [used, setUsed] = useState(readGestures)
  const latest = useRef(used)
  const markUsed = useCallback((gesture: NavGesture) => {
    if (latest.current.has(gesture)) return
    const next = new Set([...latest.current, gesture])
    latest.current = next
    setUsed(next)
    try { localStorage.setItem(storageKey, [...next].join(',')) } catch { /* storage is optional in embeds */ }
  }, [])
  return { used, markUsed }
}

export function GestureHints({ mode, touch, visible, used }: {
  mode: NavMode
  touch: boolean
  visible: boolean
  used: Set<NavGesture>
}) {
  const reduced = useReducedMotion()
  const hints = mode === 'orbit'
    ? [{ id: 'orbit', label: 'Drag to orbit', Icon: IconOrbit }, { id: 'zoom', label: touch ? 'Pinch to zoom' : 'Scroll to zoom', Icon: IconZoom }] as const
    : mode === 'walk' ? [{ id: 'walk', label: touch ? 'Tap to walk · Drag from lower left' : 'Click the floor to walk', Icon: IconWalk }] as const : []
  return (
    <div className="hint" aria-live="polite">
      <AnimatePresence>
        {visible && hints.filter(({ id }) => !used.has(id)).map(({ id, label, Icon }) => (
          <motion.span key={id} className="glass hint-chip"
            initial={reduced ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : fade}>
            <Icon size={16} /> {label}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}
