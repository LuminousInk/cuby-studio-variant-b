import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { paintGrain } from '../engine/paintGrain'
import { PAINT_FINISHES } from '../model/surfaceColor'
import type { PaintFinish, SurfaceColor, SurfaceColorEditor, SurfaceColors } from '../model/surfaceColor'
import { COLLECTIONS, DESIGNER_CHIPS, chromaAt, fromHex, nearestChip, radiusAt, toHex, toRgb, wrapHue } from './luxuryColorMath'
import type { Collection, Oklch } from './luxuryColorMath'

const PI2 = 2 * Math.PI
const angle = (h: number) => h / 360 * PI2 - Math.PI / 2
const lightnessOf = (hex: string) => Math.max(.15, Math.min(.98, fromHex(hex).l))
const pixelSize = 180

interface Props {
  value: SurfaceColor
  onPreview: (value?: SurfaceColor) => void
  onChange: (value: SurfaceColor) => void
  exterior?: boolean
  wood?: boolean
}

export function LuxuryColorWheel({ value, onPreview, onChange, exterior, wood }: Props) {
  const description = useId()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [snap, setSnap] = useState(true)
  const [collection, setCollection] = useState<Collection>(() => nearestChip(fromHex(value.hex)).collection)
  const [draft, setDraft] = useState<SurfaceColor>()
  const [grain, setGrain] = useState<{ finish: PaintFinish; url: string }>()
  const pending = useRef<SurfaceColor>(undefined)
  const frame = useRef(0)
  const gesture = useRef<'wheel' | 'lightness' | null>(null)
  const latest = useRef({ onPreview, onChange })
  latest.current = { onPreview, onChange }
  const selected = draft ?? value
  const selectedColor = fromHex(selected.hex)
  const axis = lightnessOf(value.hex)
  const chips = DESIGNER_CHIPS.filter((chip) => chip.collection === collection)
  const name = DESIGNER_CHIPS.find((chip) => chip.hex === selected.hex)?.name ?? 'Custom colour'

  useEffect(() => () => {
    cancelAnimationFrame(frame.current)
    if (gesture.current) latest.current.onPreview()
  }, [])

  useEffect(() => {
    let active = true
    void paintGrain(selected.finish).then(({ preview }) => {
      if (active) setGrain({ finish: selected.finish, url: preview })
    }).catch(() => { /* The mixer remains usable when a grain image is unavailable. */ })
    return () => { active = false }
  }, [selected.finish])

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const image = context.createImageData(pixelSize, pixelSize)
    for (let y = 0; y < pixelSize; y++) for (let x = 0; x < pixelSize; x++) {
      const dx = (x + .5) / pixelSize * 2 - 1, dy = (y + .5) / pixelSize * 2 - 1
      const radius = Math.hypot(dx, dy)
      if (radius > 1) continue
      const h = wrapHue((Math.atan2(dy, dx) + Math.PI / 2) / PI2 * 360)
      const p = (y * pixelSize + x) * 4
      const [r, g, b] = toRgb({ l: axis, c: chromaAt(radius, axis), h })
      image.data[p] = r
      image.data[p + 1] = g
      image.data[p + 2] = b
      image.data[p + 3] = 255
    }
    context.putImageData(image, 0, 0)
  }, [axis])

  function preview(next: SurfaceColor) {
    pending.current = next
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      if (!pending.current) return
      setDraft(pending.current)
      latest.current.onPreview(pending.current)
    })
  }

  function end(commit: boolean) {
    if (!gesture.current) return
    const next = pending.current
    gesture.current = null
    pending.current = undefined
    cancelAnimationFrame(frame.current)
    frame.current = 0
    setDraft(undefined)
    if (commit && next) latest.current.onChange(next)
    else latest.current.onPreview()
  }

  function wheelValue(color: Oklch): SurfaceColor {
    return { ...selected, hex: snap ? nearestChip(color, collection).hex : toHex(color) }
  }

  function pointerColor(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width * 2 - 1
    const y = (event.clientY - rect.top) / rect.height * 2 - 1
    const h = wrapHue((Math.atan2(y, x) + Math.PI / 2) / PI2 * 360)
    return wheelValue({ l: axis, c: chromaAt(Math.hypot(x, y), axis), h })
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    let { h } = selectedColor
    let radius = radiusAt(selectedColor)
    const step = event.shiftKey ? 15 : 4
    switch (event.key) {
      case 'ArrowLeft': h -= step; break
      case 'ArrowRight': h += step; break
      case 'ArrowDown': radius -= step / 100; break
      case 'ArrowUp': radius += step / 100; break
      case 'Home': radius = 0; break
      case 'End': radius = 1; break
      default: return
    }
    event.preventDefault()
    if (snap) {
      const index = chips.findIndex((chip) => chip.hex === selected.hex)
      const delta = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? chips.length - 1 : (index + chips.length + delta) % chips.length
      onChange({ ...value, hex: chips[next].hex })
    } else onChange(wheelValue({ l: axis, c: chromaAt(radius, axis), h: wrapHue(h) }))
  }

  const position = (color: Oklch, scale = 1) => {
    const distance = Math.min(.96, radiusAt(color) * scale) * 50
    return { left: (50 + Math.cos(angle(color.h)) * distance) + '%', top: (50 + Math.sin(angle(color.h)) * distance) + '%' }
  }
  const finishes = (Object.keys(PAINT_FINISHES) as PaintFinish[]).filter((finish) =>
    (exterior || finish !== 'stucco') && (wood || finish !== 'stain') || value.finish === finish,
  )
  const track = 'linear-gradient(90deg,' + [.15, .32, .5, .68, .84, .98]
    .map((l) => toHex({ ...selectedColor, l })).join(',') + ')'
  return <section className="luxury-wheel" data-grain={grain?.finish === selected.finish ? grain.finish : undefined} aria-label="Surface colour and finish" style={{
    '--paint': selected.hex, '--grain': grain?.finish === selected.finish ? `url("${grain.url}")` : 'none',
  } as CSSProperties}>
    <div className="paint-wheel" role="slider" aria-label="Hue and chroma" aria-describedby={description} aria-valuemin={0}
      aria-valuemax={359} aria-valuenow={Math.min(359, Math.round(selectedColor.h))}
      aria-valuetext={`${name}, ${Math.round(selectedColor.h)} degrees, chroma ${selectedColor.c.toFixed(3)}`} tabIndex={0}
      onKeyDown={keyboard}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return
        gesture.current = 'wheel'
        event.currentTarget.setPointerCapture(event.pointerId)
        preview(pointerColor(event))
      }}
      onPointerMove={(event) => {
        if (gesture.current === 'wheel' && event.currentTarget.hasPointerCapture(event.pointerId)) preview(pointerColor(event))
      }}
      onPointerUp={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
        pending.current = pointerColor(event)
        end(true)
      }}
      onLostPointerCapture={() => end(false)} onPointerCancel={() => end(false)}>
      <canvas ref={canvas} width={pixelSize} height={pixelSize} aria-hidden="true" />
      <div className="paint-wheel-grain" aria-hidden="true" />
      <div className="paint-ring" aria-hidden="true" />
      {DESIGNER_CHIPS.map((chip) => <i key={chip.hex} data-collection={chip.collection === collection ? 'active' : undefined}
        className="paint-wheel-dot" style={{ ...position(chip.color), '--dot': chip.hex } as CSSProperties} aria-hidden="true" />)}
      <span className="paint-wheel-cursor" style={position(selectedColor)} aria-hidden="true" />
      <div className="paint-deck" aria-hidden="true">
        <div className="paint-sample paint-texture" />
        <div className="paint-deck-copy"><strong>{name}</strong><code>{selected.hex.toUpperCase()}</code></div>
      </div>
    </div>
    <span id={description} className="paint-sr">Drag around to change hue and outwards to add colour. Use the arrow keys to browse chips, or switch off Snap to adjust hue with left and right and chroma with up and down.</span>
    <label className="paint-light">
      <span>Lightness</span>
      <div className="paint-light-track paint-texture" style={{ backgroundImage: track }}>
        <input type="range" min="15" max="98" step=".5" aria-label="Lightness"
          value={Math.max(15, Math.min(98, Math.round(selectedColor.l * 200) / 2))}
          onPointerDown={() => { gesture.current = 'lightness' }}
          onPointerUp={() => end(true)} onPointerCancel={() => end(false)} onBlur={() => end(true)}
          onChange={(event) => {
            const hex = toHex({ ...selectedColor, l: Number(event.currentTarget.value) / 100 })
            if (gesture.current === 'lightness') preview({ ...value, hex })
            else onChange({ ...value, hex })
          }} />
      </div>
    </label>
    <div className="paint-options">
      <label className="paint-finish"><span>Finish</span>
        <select aria-label="Finish" value={selected.finish} onChange={(event) => onChange({ ...value, finish: event.currentTarget.value as PaintFinish })}>
          {finishes.map((finish) => <option key={finish} value={finish}>{PAINT_FINISHES[finish]}</option>)}
        </select>
      </label>
      <label className="paint-snap"><input type="checkbox" checked={snap} onChange={(event) => setSnap(event.currentTarget.checked)} /> Snap to chips</label>
    </div>
    <div className="paint-collections" role="group" aria-label="Colour collections">
      {COLLECTIONS.map((item) => <button type="button" key={item} aria-pressed={collection === item} onClick={() => setCollection(item)}>{item}</button>)}
    </div>
    <div className="paint-chips" role="group" aria-label={collection + ' colours'}>
      {chips.map((chip) => <button type="button" key={chip.hex} className="paint-chip paint-texture" title={chip.name} aria-label={chip.name}
        aria-pressed={chip.hex === selected.hex} style={{ backgroundColor: chip.hex }} onClick={() => onChange({ ...value, hex: chip.hex })} />)}
    </div>
  </section>
}

export function SurfaceColorControl({ editor, target, original, exterior, wood, showHistory = true }: {
  editor: SurfaceColorEditor; target: keyof SurfaceColors; original: SurfaceColor; exterior?: boolean; wood?: boolean; showHistory?: boolean
}) {
  return <>
    <LuxuryColorWheel key={target} value={editor.colors[target] ?? original} exterior={exterior} wood={wood}
      onPreview={(value) => editor.preview(target, value)} onChange={(value) => editor.change(target, value)} />
    {showHistory && <div className="config-paint-history" role="group" aria-label="Colour history">
      <button type="button" disabled={!editor.colors[target]} onClick={() => editor.change(target)}>Restore original</button>
      <button type="button" disabled={!editor.canUndo} onClick={editor.undo}>Undo colour</button>
      <button type="button" disabled={!editor.canRedo} onClick={editor.redo}>Redo colour</button>
    </div>}
  </>
}
