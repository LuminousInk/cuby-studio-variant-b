import { useState } from 'react'
import type { NavMode } from '../nav/Navigator'
import './gestureHints.css'

const instructions = {
  orbit: {
    desktop: 'Drag to orbit · Right-drag to pan · Scroll or pinch to zoom',
    touch: 'Drag to orbit · Pinch to zoom · Slide with two fingers to pan',
  },
  walk: {
    desktop: 'Drag to look · Click to walk · WASD to move · Shift to run',
    touch: 'Drag to look · Tap the floor to walk · Use the stick to move',
  },
  plan: {
    desktop: 'Drag to pan · Scroll to zoom · Click a room to enter',
    touch: 'Drag to pan · Pinch to zoom · Tap a room to enter',
  },
}
const dismissedInPage = new Set<string>()

function wasDismissed(key: string) {
  try { return dismissedInPage.has(key) || sessionStorage.getItem(key) === '1' }
  catch { return dismissedInPage.has(key) }
}

export function GestureHints({ available, idle, mode, touch }: { available: boolean; idle: boolean; mode: NavMode; touch: boolean }) {
  const device = touch ? 'touch' : 'desktop'
  const key = `cuby.viewer.controls.${mode}.${device}`
  const [dismissed, setDismissed] = useState<string[]>([])
  if (!available || dismissed.includes(key) || wasDismissed(key)) return null

  function dismiss() {
    dismissedInPage.add(key)
    try { sessionStorage.setItem(key, '1') } catch { /* Fall back to memory in a restricted embed. */ }
    setDismissed((keys) => [...keys, key])
  }

  return (
    <div className="hint gesture-hint" inert={idle}>
      <p role="status">{instructions[mode][device]}</p>
      <button type="button" onClick={dismiss}>Got it</button>
    </div>
  )
}
