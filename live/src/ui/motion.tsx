import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { motion, useIsPresent, useReducedMotion } from 'motion/react'
import type { Transition } from 'motion/react'

export const spring: Transition = { type: 'spring', stiffness: 340, damping: 34, mass: 0.85 }
export const fade: Transition = { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
export const handoffMs = 580
export const handoff: Transition = { duration: handoffMs / 1000, ease: [0.22, 1, 0.36, 1] }

/** A sandboxed cross-origin viewer can require a user gesture to set focus. */
export function focusAfterRender(target: HTMLElement | null | undefined) {
  if (window.top !== window.self && navigator.userActivation?.isActive === false) return
  target?.focus({ preventScroll: true })
}

export function Selection({ id }: { id: string }) {
  const reduced = useReducedMotion()
  return <motion.span className="selection" aria-hidden layoutId={reduced ? undefined : id} transition={spring} />
}

export function PanelSurface({ id, label, className, side = 'right', modal, surfaceRef, style, children }: {
  id: string
  label: string
  className: string
  side?: 'left' | 'right' | 'bottom'
  modal?: boolean
  surfaceRef?: RefObject<HTMLElement | null>
  style?: CSSProperties
  children: ReactNode
}) {
  const localRef = useRef<HTMLElement>(null)
  const ref = surfaceRef ?? localRef
  const present = useIsPresent()
  const reduced = useReducedMotion()
  const sheet = matchMedia('(max-width: 760px)').matches && side !== 'left'
  const offset = reduced ? {} : sheet || side === 'bottom' ? { y: 28 } : { x: side === 'left' ? -24 : 24 }

  useLayoutEffect(() => {
    focusAfterRender(ref.current?.querySelector<HTMLElement>('[data-panel-focus]'))
  }, [])

  return (
    <motion.aside ref={ref} id={id} role="dialog" aria-label={label} aria-modal={modal} className={className} style={style} inert={!present}
      onKeyDown={modal ? (event) => {
        if (event.key !== 'Tab') return
        const controls = event.currentTarget.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href]')
        const first = controls[0] as HTMLElement | undefined
        const last = controls[controls.length - 1] as HTMLElement | undefined
        const edge = event.shiftKey ? first : last
        if (document.activeElement !== edge) return
        event.preventDefault()
        const next = event.shiftKey ? last : first
        next?.focus()
      } : undefined}
      initial={reduced ? false : { opacity: 0, ...offset }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, ...offset, transition: reduced ? { duration: 0 } : fade }}
      transition={spring}>
      {children}
    </motion.aside>
  )
}
