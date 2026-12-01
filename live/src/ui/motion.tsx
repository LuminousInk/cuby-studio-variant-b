import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { motion, useIsPresent, useReducedMotion } from 'motion/react'
import type { Transition } from 'motion/react'

// Keep these values in sync with the custom properties in luxury.css.
export const ease = {
  out: [.16, 1, .3, 1],
  inOut: [.65, 0, .35, 1],
  sheet: [.32, .72, 0, 1],
} satisfies Record<string, [number, number, number, number]>
export const duration = {
  press: 160, hover: 400, fade: 500, panel: 700, scene: 800, hero: 1100, stagger: 120, ambient: 24000,
}
const stiffness = 140
const mass = 1
export const spring = { type: 'spring', stiffness, mass, damping: 2 * Math.sqrt(stiffness * mass), velocity: 0 } satisfies Transition
export const fade = { duration: duration.fade / 1000, ease: ease.out }
export const panelTransition = { duration: duration.panel / 1000, ease: ease.out }
export const handoffMs = duration.scene
export const handoff = { duration: handoffMs / 1000, ease: ease.inOut }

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
        const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex]')]
          .filter((control) => control.tabIndex >= 0 && !control.matches(':disabled') &&
            !control.closest('[inert]') && control.getClientRects().length && getComputedStyle(control).visibility === 'visible')
        const first = controls[0]
        const last = controls.at(-1)
        const edge = event.shiftKey ? first : last
        if (document.activeElement !== edge) return
        event.preventDefault()
        const next = event.shiftKey ? last : first
        next?.focus()
      } : undefined}
      initial={{ opacity: 0, ...offset }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, ...offset, transition: fade }}
      transition={reduced ? fade : panelTransition}>
      {children}
    </motion.aside>
  )
}
