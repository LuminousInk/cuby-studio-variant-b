import { useLayoutEffect, useState } from 'react'
import type { NavMode } from '../nav/Navigator'

const storageKey = 'cuby.viewer.hint-dismissed'
let dismissedInPage = false

function wasDismissed() {
  try { return dismissedInPage || sessionStorage.getItem(storageKey) === '1' }
  catch { return dismissedInPage }
}

export function GestureHints({ available, idle, mode, touch }: { available: boolean; idle: boolean; mode: NavMode; touch: boolean }) {
  const [dismissed, setDismissed] = useState(wasDismissed)
  useLayoutEffect(() => {
    if (!available || dismissed) return
    const dismiss = () => {
      dismissedInPage = true
      setDismissed(true)
      try { sessionStorage.setItem(storageKey, '1') } catch { /* Use in-memory state in a restricted embed. */ }
    }
    const inputs = ['pointerdown', 'wheel', 'keydown', 'click'] as const
    for (const type of inputs) window.addEventListener(type, dismiss, { capture: true, passive: true })
    return () => {
      for (const type of inputs) window.removeEventListener(type, dismiss, { capture: true })
    }
  }, [available, dismissed])

  const hint = mode === 'walk' ? (touch ? 'Tap the floor to walk' : 'Click the floor to walk')
    : mode === 'plan' ? 'Drag to pan' : 'Drag to look around'

  return <p className="hint" data-dismissed={!available || dismissed || undefined} inert={!available || idle || dismissed}>{hint}</p>
}
