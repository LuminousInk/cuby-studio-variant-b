import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { motion, useIsPresent, useReducedMotion } from 'motion/react'
import type { Transition } from 'motion/react'

export const spring: Transition = { type: 'spring', stiffness: 340, damping: 34, mass: 0.85 }
export const fade: Transition = { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
export const handoffMs = 580
export const handoff: Transition = { duration: handoffMs / 1000, ease: [0.22, 1, 0.36, 1] }

export function Selection({ id }: { id: string }) {
  const reduced = useReducedMotion()
  return <motion.span className="selection" aria-hidden layoutId={reduced ? undefined : id} transition={spring} />
}

export function PanelSurface({ id, label, className, side = 'right', children }: {
  id: string
  label: string
  className: string
  side?: 'left' | 'right' | 'bottom'
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  const present = useIsPresent()
  const reduced = useReducedMotion()
  const sheet = matchMedia('(max-width: 760px)').matches && side !== 'left'
  const offset = reduced ? {} : sheet || side === 'bottom' ? { y: 28 } : { x: side === 'left' ? -24 : 24 }

  useLayoutEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-panel-focus]')?.focus({ preventScroll: true })
  }, [])

  return (
    <motion.aside ref={ref} id={id} role="dialog" aria-label={label} className={className} inert={!present}
      initial={reduced ? false : { opacity: 0, ...offset }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, ...offset, transition: reduced ? { duration: 0 } : fade }}
      transition={spring}>
      {children}
    </motion.aside>
  )
}
