import { useEffect, useRef, useState } from 'react'
import type { Engine } from '../engine/Engine'
import { photoPresets } from '../engine/photoSettings'
import type { PhotoSettings, PhotoShot } from '../engine/photoSettings'
import type { HomeSpec } from '../model/spec'
import { IconCamera, IconClose } from './icons'
import { saveFile } from './save'

interface PhotoImage extends PhotoShot {
  blob: Blob
  url: string
}

const currentView: PhotoShot = { id: 'photo', label: 'Current view' }
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

export function PhotoPanel({ engine, home, onClose, onToast }: { engine: Engine; home: HomeSpec; onClose: () => void; onToast: (m: string) => void }) {
  const profile = engine.photoProfile()
  const presets = photoPresets(home)
  const [selected, setSelected] = useState(currentView.id)
  const [settings, setSettings] = useState<PhotoSettings>({ longEdge: profile.longEdge, tiles: profile.tiles, depthOfField: false })
  const [progress, setProgress] = useState<{ shot: PhotoShot; number: number; total: number; samples: number } | null>(null)
  const [images, setImages] = useState<PhotoImage[]>([])
  const [review, setReview] = useState<PhotoImage | null>(null)
  const [saving, setSaving] = useState(false)
  const imagesRef = useRef<PhotoImage[]>([])
  const runId = useRef(0)

  useEffect(() => () => {
    runId.current++
    engine.stopPhoto()
    for (const image of imagesRef.current) URL.revokeObjectURL(image.url)
  }, [engine])

  const stop = () => {
    runId.current++
    engine.stopPhoto()
    setProgress(null)
  }

  const render = async (shots: PhotoShot[]) => {
    const id = ++runId.current
    setReview(null)
    setProgress({ shot: shots[0], number: 1, total: shots.length, samples: 0 })
    try {
      const photo = await engine.startPhoto(shots, settings)
      if (id !== runId.current) return
      if (!photo) throw new Error('Photo rendering was interrupted')
      for (const [index, shot] of shots.entries()) {
        if (index > 0) photo.setShot(index)
        const current = { shot, number: index + 1, total: shots.length, samples: 0 }
        setProgress(current)
        let shownSamples = 0
        while (photo.samples < photo.targetSamples) {
          await nextFrame()
          if (id !== runId.current) return
          if (engine.photo !== photo || photo.error) throw photo.error ?? new Error('Photo rendering was interrupted')
          if (photo.samples !== shownSamples) {
            shownSamples = photo.samples
            setProgress({ ...current, samples: shownSamples })
          }
        }
        const blob = await photo.capture()
        if (id !== runId.current) return
        const old = imagesRef.current.find((image) => image.id === shot.id)
        const image = { ...shot, blob, url: URL.createObjectURL(blob) }
        imagesRef.current = [...imagesRef.current.filter((i) => i.id !== shot.id), image]
        if (old) URL.revokeObjectURL(old.url)
        setImages(imagesRef.current)
      }
      setReview(imagesRef.current.find((image) => image.id === shots[0].id) ?? null)
      stop()
    } catch (error) {
      if (id !== runId.current) return
      console.error('Photo rendering failed', error)
      onToast(error instanceof Error ? error.message : 'Could not render the photo')
      stop()
    }
  }

  const save = async (image?: PhotoImage) => {
    const id = image?.id ?? progress?.shot.id
    if (!id) return
    setSaving(true)
    try {
      const blob = image?.blob ?? await engine.photo?.capture()
      if (blob) onToast(await saveFile(`cuby-${home.id}-${id}.png`, blob))
    } catch {
      onToast('Could not save the photo')
    } finally {
      setSaving(false)
    }
  }

  const shot = presets.find((preset) => preset.id === selected) ?? currentView
  const samples = progress?.samples ?? 0
  const status = !engine.photo ? 'Preparing scene' : samples === 0 ? 'Rendering preview' : samples < 8 ? 'Preview' : samples < profile.samples ? 'Refining' : 'Complete'
  return (
    <>
      {review && <img className="photo-review" src={review.url} alt={`${home.name} · ${review.label}`} />}
      <aside className="photo glass" aria-label="Ray-traced photo">
        <div className="drawer-head">
          <span><IconCamera size={16} /> Ray-traced photo</span>
          <button onClick={() => { stop(); onClose() }} aria-label="Close photo mode"><IconClose /></button>
        </div>
        <div className="photo-body">
          {!progress && (
            <>
              <div className="photo-settings">
                <label className="photo-shot">Shot
                  <select value={selected} onChange={(event) => { setSelected(event.target.value); setReview(null) }}>
                    {[currentView, ...presets].map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                  </select>
                </label>
                <label>Resolution
                  <select value={settings.longEdge} onChange={(event) => setSettings({ ...settings, longEdge: Number(event.target.value) })}>
                    {profile.resolutions.map((edge) => <option key={edge} value={edge}>{edge} px long edge</option>)}
                  </select>
                </label>
                <label>Tiles
                  <select value={settings.tiles} onChange={(event) => setSettings({ ...settings, tiles: Number(event.target.value) })}>
                    {[1, 2, 3, 4].map((tiles) => <option key={tiles} value={tiles}>{tiles} × {tiles}</option>)}
                  </select>
                </label>
              </div>
              <label className="photo-focus"><input type="checkbox" checked={settings.depthOfField} onChange={(event) => setSettings({ ...settings, depthOfField: event.target.checked })} /> Depth of field</label>
              <div className="photo-actions">
                <button className="primary" onClick={() => void render([shot])}>Render shot</button>
                <button onClick={() => void render(presets)} disabled={presets.length === 0}>Render all</button>
              </div>
            </>
          )}
          {progress && (
            <>
              <div className="photo-shot-status" role="status">{progress.shot.label}{progress.total > 1 && ` · ${progress.number} of ${progress.total}`}</div>
              <progress className="photo-meter" aria-label="Render quality" max={profile.samples} value={samples} />
              <div className="photo-stats"><b>{status}</b><span>{samples} / {profile.samples} samples</span></div>
              <div className="photo-actions">
                <button className="primary" disabled={!samples || saving} onClick={() => void save()}>Save preview</button>
                <button onClick={stop}>Stop</button>
              </div>
            </>
          )}
          {images.length > 0 && (
            <section className="photo-gallery" aria-label="Photo gallery">
              <div className="photo-thumbnails">
                {images.map((image) => (
                  <button key={image.id} type="button" aria-pressed={review === image} disabled={!!progress} onClick={() => setReview(image)}>
                    <img src={image.url} alt="" />
                    <span>{image.label}</span>
                  </button>
                ))}
              </div>
              {review && (
                <div className="photo-actions">
                  <button className="primary" disabled={saving} onClick={() => void save(review)}>Save PNG</button>
                  <button onClick={() => setReview(null)}>Back to live view</button>
                </div>
              )}
            </section>
          )}
        </div>
      </aside>
    </>
  )
}
