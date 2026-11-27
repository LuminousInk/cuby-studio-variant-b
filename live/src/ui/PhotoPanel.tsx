import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useIsPresent } from 'motion/react'
import type { Engine } from '../engine/Engine'
import type { HomeSpec } from '../model/spec'
import { IconCamera, IconClose } from './icons'
import { saveFile } from './save'
import { PanelSurface } from './motion'

/** Ray-traced photo: progressive GPU path tracing of the current view, then save as an image. */
export function PhotoPanel({ engine, home, onClose, onToast }: { engine: Engine; home: HomeSpec; onClose: () => void; onToast: (m: string) => void }) {
  const present = useIsPresent()
  const active = useRef(present)
  const [phase, setPhase] = useState<'idle' | 'building' | 'tracing'>('idle')
  const [samples, setSamples] = useState(0)
  useEffect(() => {
    if (!present || phase !== 'tracing') return
    const t = setInterval(() => setSamples(Math.floor(engine.photoSamples())), 250)
    return () => clearInterval(t)
  }, [phase, engine, present])
  useLayoutEffect(() => {
    if (!present) return
    active.current = true
    return () => { active.current = false; engine.stopPhoto() }
  }, [engine, present])
  const start = async () => {
    setPhase('building')
    await new Promise((r) => setTimeout(r, 30))
    if (!active.current) return
    try {
      await engine.startPhoto()
      if (active.current) setPhase('tracing')
    } catch (e) {
      if (!active.current) return
      console.error(e)
      setPhase('idle')
    }
  }
  const stop = () => { engine.stopPhoto(); setPhase('idle'); setSamples(0) }
  const save = () => {
    engine.canvas.toBlob((b) => { if (b) void saveFile(`cuby-${home.id}-photo.png`, b).then(onToast) }, 'image/png')
  }
  const quality = samples < 16 ? 'Preview' : samples < 96 ? 'Refining' : samples < 300 ? 'Good' : 'Studio'
  return (
    <PanelSurface id="photo-panel" className="photo glass" label="Ray-traced photo">
      <div className="drawer-head"><span><IconCamera size={16} /> Ray-traced photo</span><button onClick={() => { stop(); onClose() }} aria-label="Close photo panel" data-panel-focus><IconClose /></button></div>
      {phase === 'idle' && (
        <div className="photo-body">
          <p>Render the current view with ray-traced lighting and reflections.</p>
          <button className="primary" onClick={start}>Render this view</button>
          <small>Image quality improves as the render accumulates samples.</small>
        </div>
      )}
      {phase === 'building' && <div className="photo-body"><p>Preparing the scene…</p></div>}
      {phase === 'tracing' && (
        <div className="photo-body">
          <div className="photo-meter"><i style={{ width: `${Math.min(100, (samples / 300) * 100)}%` }} /></div>
          <div className="photo-stats"><b>{quality}</b><span>{samples} samples</span></div>
          <div className="photo-actions"><button className="primary" onClick={save}>Save image</button><button onClick={stop}>Back to live view</button></div>
        </div>
      )}
    </PanelSurface>
  )
}
