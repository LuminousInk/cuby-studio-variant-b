import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { usePresentationPointers } from './presentationGestures'
import type { RenderShot } from './presentationData'

const fitted = { scale: 1, x: 0, y: 0 }
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export function RenderZoom({ shot }: { shot: RenderShot }) {
  const surface = useRef<HTMLDivElement>(null)
  const [natural, setNatural] = useState({ width: 0, height: 0 })
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [transform, setTransform] = useState(fitted)
  const [failed, setFailed] = useState(false)
  const fit = natural.width ? Math.min(size.width / natural.width, size.height / natural.height, 1) : 0
  const width = natural.width * fit, height = natural.height * fit
  const max = fit ? clamp(2 / fit, 3, 8) : 1

  useLayoutEffect(() => {
    const element = surface.current!
    const observer = new ResizeObserver(([{ contentRect }]) => setSize({ width: contentRect.width, height: contentRect.height }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  function constrain(scale: number, x: number, y: number) {
    const xLimit = Math.max(0, (width * scale - size.width) / 2)
    const yLimit = Math.max(0, (height * scale - size.height) / 2)
    return { scale, x: clamp(x, -xLimit, xLimit), y: clamp(y, -yLimit, yLimit) }
  }

  useLayoutEffect(() => {
    setTransform((value) => constrain(Math.min(value.scale, max), value.x, value.y))
  }, [width, height, size.width, size.height, max])

  function move(factor: number, dx: number, dy: number, x: number, y: number) {
    setTransform((prev) => {
      const scale = clamp(prev.scale * factor, 1, max)
      const ratio = scale / prev.scale
      return constrain(scale, x + (prev.x - x) * ratio + dx, y + (prev.y - y) * ratio + dy)
    })
  }

  const pointers = usePresentationPointers((from, to, pinch) => {
    const rect = surface.current!.getBoundingClientRect()
    move(pinch, to.x - from.x, to.y - from.y, from.x - rect.left - rect.width / 2, from.y - rect.top - rect.height / 2)
  })

  useEffect(() => {
    const element = surface.current!
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1)
      move(Math.exp(-delta * 0.002), 0, 0, event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [width, height, size.width, size.height, max])

  const zoom = (factor: number) => move(factor, 0, 0, 0, 0)
  return (
    <>
      <div ref={surface} className="presentation-zoom-surface" data-zoomed={transform.scale > 1}
        tabIndex={0} role="group" aria-label="Render. Use plus and minus to zoom, arrows to pan, and zero to fit."
        aria-busy={!natural.width && !failed} {...pointers}
        onDoubleClick={(event) => {
          if (transform.scale > 1) setTransform(fitted)
          else {
            const rect = event.currentTarget.getBoundingClientRect()
            move(2, 0, 0, event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2)
          }
        }} onKeyDown={(event) => {
          switch (event.key) {
            case '+': case '=': zoom(1.5); break
            case '-': zoom(1 / 1.5); break
            case '0': setTransform(fitted); break
            case 'ArrowLeft': move(1, 48, 0, 0, 0); break
            case 'ArrowRight': move(1, -48, 0, 0, 0); break
            case 'ArrowUp': move(1, 0, 48, 0, 0); break
            case 'ArrowDown': move(1, 0, -48, 0, 0); break
            default: return
          }
          event.preventDefault()
        }}>
        <img src={shot.src} alt={`${shot.homeName} · ${shot.label}`} draggable={false}
          onLoad={({ currentTarget }) => setNatural({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
          onError={() => setFailed(true)} style={{ width, height, transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})` }} />
        {!natural.width && <span className="presentation-status" role="status">{failed ? 'This render could not load.' : 'Loading render…'}</span>}
      </div>
      <div className="presentation-zoom-controls" role="group" aria-label="Image zoom">
        <button aria-label="Zoom out" disabled={transform.scale === 1} onClick={() => zoom(1 / 1.5)}>−</button>
        <button aria-label="Fit image" onClick={() => setTransform(fitted)}>{Math.round(transform.scale * 100)}%</button>
        <button aria-label="Zoom in" disabled={transform.scale >= max} onClick={() => zoom(1.5)}>+</button>
      </div>
    </>
  )
}
