import { useState } from 'react'
import { archExamples, archPrompt } from '../model/archExamples'
import type { ArchDiagnostic } from '../model/arch'
import type { HomeSpec } from '../model/spec'

export function ArchPlanInput({ spec, onLoad }: { spec: HomeSpec; onLoad: (home: HomeSpec) => void }) {
  const [open, setOpen] = useState(!spec.levels.some((L) => L.walls.length || L.rooms.length))
  const [source, setSource] = useState('')
  const [diagnostics, setDiagnostics] = useState<ArchDiagnostic[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)

  const load = async (text: string) => {
    if (!text.trim() || busy) return
    setBusy(true)
    setMessage('')
    try {
      const { archToHome, prepareImportedPlan } = await import('../model/arch')
      const result = archToHome(text, spec.id)
      setDiagnostics(result.diagnostics)
      if (!result.home) return
      onLoad(prepareImportedPlan(result.home, spec))
      setOpen(result.diagnostics.length > 0)
      setMessage(`Loaded ${result.home.name}.`)
    } catch {
      setDiagnostics([])
      setMessage('The plan could not be opened. Check the .arch text and try again.')
    } finally {
      setBusy(false)
    }
  }

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(archPrompt)
      setMessage('Prompt copied.')
    } catch {
      setShowPrompt(true)
      setMessage('Select and copy the prompt below.')
    }
  }

  return <details className="ed-arch" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Describe your home</summary>
    <div className="ed-arch-fields">
      <div className="ed-arch-actions">
        <button type="button" onClick={() => void copyPrompt()}>Copy a prompt for Claude/ChatGPT</button>
      </div>
      {showPrompt && <textarea aria-label="Prompt for Claude or ChatGPT" readOnly value={archPrompt} onFocus={(event) => event.currentTarget.select()} rows={3} />}
      <div className="ed-arch-actions" aria-label="Example plans">
        {archExamples.map(({ name, source: example }) => <button type="button" key={name} disabled={busy} onClick={() => {
          setSource(example)
          void load(example)
        }}>{name}</button>)}
      </div>
      <textarea aria-label="Home plan text (.arch)" placeholder="Paste .arch plan text" autoCapitalize="off" autoCorrect="off"
        spellCheck={false} value={source} disabled={busy} rows={3} onChange={(event) => {
          setSource(event.target.value); setDiagnostics([]); setMessage('')
        }} />
      <div className="ed-arch-actions">
        <button className="ed-primary" type="button" disabled={busy || !source.trim()} onClick={() => void load(source)}>
          {busy ? 'Checking plan…' : 'Load plan'}
        </button>
        {message && <span role="status">{message}</span>}
      </div>
    </div>
    {diagnostics.length > 0 && <ul className="ed-arch-diagnostics" role={diagnostics.some((item) => item.severity === 'error') ? 'alert' : 'status'}>
      {diagnostics.slice(0, 12).map((item, i) => <li key={i} data-severity={item.severity}>
        <strong>Line {item.line}</strong> {item.message}
        {item.source.trim() && <code>{item.source.trim()}</code>}
      </li>)}
      {diagnostics.length > 12 && <li>{diagnostics.length - 12} more warnings</li>}
    </ul>}
  </details>
}
