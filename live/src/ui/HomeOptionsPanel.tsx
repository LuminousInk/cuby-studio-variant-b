import { useRef, useState } from 'react'
import type { ComparisonStills, Engine } from '../engine/Engine'
import type { HomeOptions } from '../model/options'
import type { HomeSpec } from '../model/spec'
import { Comparison } from './DesignDrawer'
import { IconClose } from './icons'
import { PanelSurface } from './motion'

export function HomeOptionsPanel({ home, options, engine, onChange, onClose, onToast }: {
  home: HomeSpec; options: HomeOptions; engine: Engine
  onChange: (options: HomeOptions) => Promise<void>; onClose: () => void; onToast: (message: string) => void
}) {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [comparison, setComparison] = useState<{ stills?: ComparisonStills; error?: boolean }>()
  const apply = async (group: string, choice?: string) => {
    if (pending.current) return
    const next = { ...options }
    if (choice) next[group] = choice
    else delete next[group]
    pending.current = true
    setBusy(true)
    try { await onChange(next) }
    catch {
      onToast('The option could not be applied.')
      await engine.setOptions(options).catch(() => {})
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const compare = async () => {
    setComparison({})
    try { setComparison({ stills: await engine.captureComparison(home.finishes) }) }
    catch { setComparison({ error: true }) }
  }
  return <PanelSurface id="options-panel" className="home-options glass" label="Options" side="right">
    <header className="explore-panel-heading"><h2>Options</h2><button type="button" aria-label="Close options" disabled={busy} data-panel-focus
      onClick={onClose}><IconClose size={18} /></button></header>
    {home.variants?.map(({ id, label, choices }) =>
      <fieldset key={id} disabled={busy}>
        <legend>{label}</legend>
        <div className="explore-segments">{choices.map((choice, index) =>
          <button type="button" key={choice.id} aria-pressed={(options[id] ?? choices[0].id) === choice.id}
            onClick={() => { if ((options[id] ?? choices[0].id) !== choice.id) void apply(id, index ? choice.id : undefined) }}>{choice.label}</button>)}</div>
      </fieldset>)}
    <button type="button" className="options-compare" disabled={busy || !Object.keys(options).length} onClick={() => void compare()}>Compare</button>
    {comparison && <Comparison {...comparison} onClose={() => setComparison(undefined)} />}
  </PanelSurface>
}
