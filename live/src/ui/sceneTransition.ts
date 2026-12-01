import { useCallback, useLayoutEffect, useRef } from 'react'
import { duration, ease } from './motion'

export function useSceneTransition() {
  const veil = useRef<HTMLDivElement>(null)
  const run = useRef<AbortController>(null)
  const cancel = useCallback(() => { run.current?.abort() }, [])

  useLayoutEffect(() => cancel, [cancel])

  const changeScene = useCallback((change: () => void) => {
    const layer = veil.current
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const iris = !reduce && typeof CSS.registerProperty === 'function'
    const aperture = iris ? 'iris' : 'fade'
    const previous = layer?.dataset.aperture === aperture ? getComputedStyle(layer) : null
    const current = previous && (iris
      ? { opacity: 1, '--scene-opening': previous.getPropertyValue('--scene-opening') }
      : { opacity: Number(previous.opacity) })
    cancel()
    if (!layer || document.hidden) { change(); return }

    const controller = new AbortController()
    run.current = controller
    const { signal } = controller
    const radius = Math.hypot(layer.clientWidth, layer.clientHeight) / 2 + 26
    const clear = iris ? { opacity: 1, '--scene-opening': radius + 'px' } : { opacity: 0 }
    const covered = iris ? { opacity: 1, '--scene-opening': '0px' } : { opacity: 1 }
    const options = { duration: duration.scene, easing: `cubic-bezier(${ease.inOut.join(',')})`, fill: 'both' } as const

    let animation = layer.animate([current ?? clear, covered], options)
    let frame = 0
    signal.addEventListener('abort', () => {
      animation.cancel()
      cancelAnimationFrame(frame)
      delete layer.dataset.aperture
      run.current = null
    }, { once: true })
    layer.dataset.aperture = aperture

    void animation.finished.then(() => {
      if (signal.aborted) return
      change()
      // Let the existing render loop submit the new camera under the veil.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          const closing = animation
          animation = layer.animate([covered, clear], options)
          closing.cancel()
          void animation.finished.then(() => controller.abort(), () => {})
        })
      })
    }, () => {})
  }, [cancel])

  return { veil, changeScene, cancelSceneChange: cancel }
}
