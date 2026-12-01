import { useRef, useState } from 'react'
import type { Engine } from '../engine/Engine'
import { hasExportWalls } from '../export/availability'
import type { ExportFormat } from '../export/download'
import type { ExportOptions } from '../export/geometry'
import type { Finishes, HomeSpec } from '../model/spec'

const formats = [
  ['pdf', 'Drawings (PDF)'],
  ['dxf', 'CAD plan (DXF)'],
  ['svg', 'Plan (SVG)', 'Downloads the complete set as individual SVG sheets in one ZIP'],
  ['ifc', 'BIM (IFC)'],
] as const

export function ExportMenu({ home, finishes, options, engine, onToast }: {
  home: HomeSpec; finishes?: Finishes; options: ExportOptions; engine?: Engine | null; onToast: (message: string) => void
}) {
  const [active, setActive] = useState<ExportFormat | null>(null)
  const pending = useRef(false)
  const enabled = hasExportWalls(home)
  const run = async (format: ExportFormat) => {
    if (!enabled || pending.current) return
    pending.current = true
    setActive(format)
    try {
      const { downloadHome } = await import('../export/download')
      onToast(await downloadHome(format, finishes ? { ...home, finishes } : home, options, engine))
    } catch (error) {
      console.error('Architectural export failed', error)
      onToast('Could not export the ' + format.toUpperCase() + ' file')
    } finally {
      pending.current = false
      setActive(null)
    }
  }
  return <section className="architecture-export" aria-label="Export">
    <h3>Export</h3>
    {!enabled && <p>Add a wall to enable drawing, CAD and BIM exports.</p>}
    <div>
      {formats.map(([format, title, description]) => <button key={format} type="button" title={description}
        disabled={!enabled || active !== null} aria-busy={active === format} onClick={() => void run(format)}>
        {active === format ? 'Preparing ' + format.toUpperCase() + '…' : title}
      </button>)}
    </div>
  </section>
}
