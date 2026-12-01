import { useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'

export const chromeIdleMs = 4000

export function watchChromeIdle(setIdle: (idle: boolean) => void) {
  let timer: ReturnType<typeof setTimeout>
  let idle = false

  const wake = (event?: Event) => {
    clearTimeout(timer)
    if (idle) {
      idle = false
      // Restore tab stops before the browser moves focus.
      if (event?.type === 'keydown') flushSync(() => setIdle(false))
      else setIdle(false)
    }
    timer = setTimeout(() => {
      idle = true
      setIdle(true)
    }, chromeIdleMs)
  }

  const events = ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'keydown', 'focusin', 'wheel'] as const
  wake()
  for (const type of events) window.addEventListener(type, wake, { capture: true, passive: true })
  return () => {
    clearTimeout(timer)
    for (const type of events) window.removeEventListener(type, wake, { capture: true })
  }
}

export function useIdleChrome(enabled: boolean) {
  const [idle, setIdle] = useState(false)
  useLayoutEffect(() => {
    setIdle(false)
    if (enabled) return watchChromeIdle(setIdle)
  }, [enabled])
  return enabled && idle
}
