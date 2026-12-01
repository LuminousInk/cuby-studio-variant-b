import { useRef, useState } from 'react'
import { canonicalInterior, interiorPackages } from '../furniture/interiorPackages'
import type { HomeSpec } from '../model/spec'
import './style-packages.css'

interface Props {
  home: HomeSpec
  active: string
  loading: string | null
  ready: boolean
  canUndo: boolean
  canRedo: boolean
  choose: (id: string) => void
  compare: (id: string) => void
  tour: () => void
  undo: () => void
  redo: () => void
}

export function StylePicker({ home, active, loading, ready, canUndo, canRedo, choose, compare, tour, undo, redo }: Props) {
  const packages = interiorPackages(home)
  const selected = packages.find(({ id }) => id === canonicalInterior(home, active)) ?? packages[0]
  const [other, setOther] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const alternate = packages.filter(({ id }) => id !== selected?.id)
  const comparison = alternate.find(({ id }) => id === other) ?? alternate[0]
  const disabled = !ready || loading !== null
  if (!selected || !comparison) return null
  return (
    <section className="style-picker interior-packages" aria-label="Interior design packages">
      <div className="style-card-list" ref={list} role="group" aria-label="Choose an interior style" aria-busy={loading !== null}>
        {packages.map(({ id, palette, description, materials }) => {
          const colors = [palette.wall, palette.floorAlbedo?.color, palette.cabinetTint, palette.counterTint]
          return (
            <button key={id} type="button" className="style-card" disabled={disabled} aria-pressed={selected.id === id}
              onClick={() => { if (selected.id !== id) choose(id) }}>
              <span className="style-card-photo" style={{
                backgroundColor: palette.wall,
                backgroundImage: `linear-gradient(120deg, ${palette.wall} 0 30%, ${palette.floorAlbedo?.color ?? palette.wall} 30% 52%, ${palette.cabinetTint} 52% 75%, ${palette.counterTint} 75%)`,
              }}>
                {loading === id ? <span className="style-card-spinner" role="status" aria-label="Loading style" />
                  : selected.id === id && <span className="style-card-check" aria-hidden="true">✓</span>}
              </span>
              <span className="style-card-info">
                <strong>{palette.label}</strong>
                <small>{description}</small>
                <span className="style-card-swatches" aria-label={materials.join(', ')}>
                  {colors.map((color, index) => <span key={index} title={materials[index]} style={{ backgroundColor: color }} />)}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="style-picker-nav">
        <div role="group" aria-label="Style history">
          <button disabled={disabled || !canUndo} onClick={undo}>Undo</button>
          <button disabled={disabled || !canRedo} onClick={redo}>Redo</button>
        </div>
        <div role="group" aria-label="Scroll through styles">
          <button aria-label="Previous styles" onClick={() => list.current?.scrollBy({ left: -178, behavior: 'smooth' })}>‹</button>
          <button aria-label="Next styles" onClick={() => list.current?.scrollBy({ left: 178, behavior: 'smooth' })}>›</button>
        </div>
      </div>
      <p className="style-picker-details">{selected.details}</p>
      <div className="style-picker-actions">
        <button className="config-action" disabled={disabled} onClick={tour}>Tour this look</button>
        <label className="style-picker-compare">
          <span>Compare with</span>
          <select disabled={disabled} value={comparison.id} onChange={(event) => setOther(event.currentTarget.value)}>
            {alternate.map(({ id, palette }) => <option key={id} value={id}>{palette.label}</option>)}
          </select>
        </label>
        <button className="config-action secondary" disabled={disabled} onClick={() => compare(comparison.id)}>Compare</button>
      </div>
    </section>
  )
}
