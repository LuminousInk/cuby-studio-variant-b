import { useEffect, useId, useState } from 'react'
import type { Engine } from '../engine/Engine'
import { PERF_STAGES } from '../engine/performanceReport'
import { IconClose } from './icons'

const milliseconds = (value: number | null | undefined) => value == null ? '—' : value.toFixed(1) + ' ms'

export function PerformancePanel({ engine, onClose }: { engine: Engine; onClose: () => void }) {
  const title = useId()
  const [report, setReport] = useState(() => engine.getPerformanceReport())
  const [notice, setNotice] = useState('')
  useEffect(() => {
    engine.setPerformanceReporting(true)
    const read = () => setReport(engine.getPerformanceReport())
    read()
    const interval = setInterval(read, 500)
    return () => { clearInterval(interval); engine.setPerformanceReporting(false) }
  }, [engine])
  const rows = [
    ['GPU class', report.gpuClass], ['Tier', report.tier], ['Governor step', String(report.step)],
    ['Rendering', report.renderState],
    ['Desktop governor', report.targetFps ? (report.adaptive ? `Auto · ${report.targetFps} fps target` : 'Fixed tier') : '—'],
    ['Governor timing', report.timingSource ?? 'Waiting for motion'],
    ['Render scale', Math.round(report.scale * 100) + '%'],
    ['MSAA / AO', `${report.msaa ? report.msaa + '×' : 'Off'} / ${report.aoMode}`],
    ['Drawing buffer', report.megapixels.toFixed(2) + ' MP'],
    ['Frame p50 / p95', `${milliseconds(report.p50)} / ${milliseconds(report.p95)}`],
    ['Frame samples', `${report.frameSamples} / 120`],
    ['Draw calls', report.calls.toLocaleString()], ['Triangles', report.triangles.toLocaleString()],
  ]
  const timings = PERF_STAGES.map((stage) => [stage, milliseconds(report.gpuMs[stage])])

  async function copy() {
    const renderer = report.renderer.replace(/\b0x[\da-f]+\b/gi, '').replace(/\(\s*\)/g, '')
      .replace(/\s+\)/g, ')').replace(/\s+/g, ' ').trim()
    const lines = [
      'Cuby Studio performance report', `GPU renderer: ${renderer || 'Unavailable'}`,
      ...rows.map(([label, value]) => `${label}: ${value}`),
      'GPU stage timings: ' + (report.gpuAvailable ? 'latest available' : 'unavailable'),
      ...timings.map(([label, value]) => `${label}: ${value}`),
    ]
    const text = lines.join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setNotice('Report copied')
    } catch {
      const before = document.activeElement as HTMLElement | null
      const input = document.createElement('textarea')
      input.value = text
      input.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
      input.readOnly = true
      document.body.append(input)
      input.select()
      try { setNotice(document.execCommand('copy') ? 'Report copied' : 'Clipboard unavailable') }
      catch { setNotice('Clipboard unavailable') }
      finally { input.remove(); before?.focus() }
    }
  }

  return <aside className="perf-report glass" aria-labelledby={title}>
    <header>
      <h2 id={title}>Performance report</h2>
      <button className="act" onClick={onClose} aria-label="Close performance report"><IconClose size={17} /></button>
    </header>
    <dl>
      <div><dt>GPU renderer</dt><dd>{report.renderer || 'Unavailable'}</dd></div>
      {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <h3>GPU stage timings</h3>
    {report.gpuAvailable
      ? <dl>{timings.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      : <p>Unavailable on this browser</p>}
    <footer><button className="act" onClick={copy}>Copy report</button><span role="status">{notice}</span></footer>
  </aside>
}
