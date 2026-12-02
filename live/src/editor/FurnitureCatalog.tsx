import * as THREE from 'three'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { SceneTextures } from '../engine/materials'
import type { MaterialLibrary } from '../engine/materials'
import { CATALOG, catalogItem, CATALOG_GROUPS, makeObject } from '../furniture/catalog'
import type { CatalogEntry } from '../furniture/catalog'

const TILE_WIDTH = 216, TILE_HEIGHT = 144, COLUMNS = 6, PAGE_SIZE = 3
export const catalogEntryKey = (entry: CatalogEntry): string => String(entry.p?.model ?? entry.type)

const atlasCache = new WeakMap<MaterialLibrary, ThumbnailAtlas>()

function disposeThumbnailGeometry(object: THREE.Object3D): void {
  if (object.userData.asset) return
  if (object instanceof THREE.Mesh) object.geometry.dispose()
  for (const child of object.children) disposeThumbnailGeometry(child)
}

class ThumbnailAtlas {
  readonly canvas = document.createElement('canvas')
  private renderer: THREE.WebGLRenderer | null = null
  private readonly tiles = new Map<string, Promise<boolean>>()
  private readonly textures = new SceneTextures('', new AbortController().signal)
  private queue = Promise.resolve()

  constructor(private readonly library: MaterialLibrary) {
    this.canvas.width = TILE_WIDTH * COLUMNS
    this.canvas.height = TILE_HEIGHT * Math.ceil(CATALOG.length / COLUMNS)
  }

  tile(entry: CatalogEntry) {
    const key = catalogEntryKey(entry)
    let tile = this.tiles.get(key)
    if (!tile) {
      tile = this.queue.then(async () => {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0))
        return this.render(entry)
      }).catch(() => false)
      this.tiles.set(key, tile)
      this.queue = tile.then(() => undefined)
    }
    return tile
  }

  copy(entry: CatalogEntry, canvas: HTMLCanvasElement) {
    const i = CATALOG.indexOf(entry)
    const x = i % COLUMNS * TILE_WIDTH, y = Math.floor(i / COLUMNS) * TILE_HEIGHT
    canvas.getContext('2d')?.drawImage(this.canvas, x, y, TILE_WIDTH, TILE_HEIGHT, 0, 0, TILE_WIDTH, TILE_HEIGHT)
  }

  private async render(entry: CatalogEntry) {
    const object = await makeObject(catalogItem(entry, [0, 0], '', `catalog-${entry.type}`), this.library.furn(), 'medium')
    if (!object) return false
    try {
      await this.textures.prepare(object)
      if (!this.renderer) {
        this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
        this.renderer.setSize(TILE_WIDTH, TILE_HEIGHT, false)
        this.renderer.setClearColor(0, 0)
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping
        this.renderer.toneMappingExposure = 1.25
      }
      const scene = new THREE.Scene()
      scene.add(object, new THREE.HemisphereLight('#fff8ee', '#a9b4b9', 2.0))
      const key = new THREE.DirectionalLight('#fff1df', 2.15)
      key.position.set(2, 4, 3)
      scene.add(key)
      const fill = new THREE.DirectionalLight('#e0edff', 1.1)
      fill.position.set(-3, 2, -2)
      scene.add(fill)
      const box = new THREE.Box3().setFromObject(object)
      const center = box.getCenter(new THREE.Vector3())
      const side = entry.type === 'art' ? 0.14 : 0.75
      const eye = new THREE.Vector3(side, entry.type === 'rug' ? 2.3 : 0.72, 1.25).normalize()
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 100)
      camera.position.copy(center).addScaledVector(eye, box.getSize(new THREE.Vector3()).length() + 1)
      camera.lookAt(center)
      camera.updateMatrixWorld()
      const projected = new THREE.Box2()
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse)
        projected.expandByPoint(new THREE.Vector2(p.x, p.y))
      }
      const mid = projected.getCenter(new THREE.Vector2())
      const extent = projected.getSize(new THREE.Vector2())
      const aspect = TILE_WIDTH / TILE_HEIGHT
      const half = Math.max(extent.x / aspect, extent.y) * 0.61
      camera.left = mid.x - half * aspect
      camera.right = mid.x + half * aspect
      camera.top = mid.y + half
      camera.bottom = mid.y - half
      camera.updateProjectionMatrix()
      this.renderer.render(scene, camera)
      const i = CATALOG.indexOf(entry)
      const x = i % COLUMNS * TILE_WIDTH, y = Math.floor(i / COLUMNS) * TILE_HEIGHT
      const g = this.canvas.getContext('2d')!
      const floor = new THREE.Vector3(center.x, box.min.y, center.z).project(camera)
      g.save()
      g.translate(x + TILE_WIDTH / 2, y + (1 - floor.y) * TILE_HEIGHT / 2)
      g.scale(Math.min(60, extent.x / half * 23), 9)
      const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      shadow.addColorStop(0, '#20252956')
      shadow.addColorStop(1, '#20252900')
      g.fillStyle = shadow
      g.fillRect(-1, -1, 2, 2)
      g.restore()
      g.drawImage(this.renderer.domElement, x, y)
      return true
    } finally {
      if (!entry.type.startsWith('model:')) disposeThumbnailGeometry(object)
    }
  }
}

function Thumbnail({ entry, library }: { entry: CatalogEntry; library: MaterialLibrary }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  useEffect(() => {
    let active = true
    let atlas = atlasCache.get(library)
    if (!atlas) atlasCache.set(library, atlas = new ThumbnailAtlas(library))
    void atlas.tile(entry).then((ready) => {
      if (!active || !ref.current) return
      if (ready) atlas.copy(entry, ref.current)
      setState(ready ? 'ready' : 'unavailable')
    })
    return () => { active = false }
  }, [entry, library])
  return <span className="catalog-image" data-thumb={state}>
    <canvas ref={ref} width={TILE_WIDTH} height={TILE_HEIGHT} aria-hidden="true" />
    {state === 'unavailable' && <span className="catalog-image-fallback">Preview unavailable</span>}
  </span>
}

interface Props {
  library: MaterialLibrary
  armed: string | null
  onArm: (entry: CatalogEntry) => void
  onPoint: (entry: CatalogEntry, x: number, y: number, commit: boolean, free?: boolean) => void
  onCancel: () => void
}

export function FurnitureCatalog({ library, armed, onArm, onPoint, onCancel }: Props) {
  const [group, setGroup] = useState<typeof CATALOG_GROUPS[number]>('Living')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const drag = useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null)
  const frame = useRef(0)
  const pendingPoint = useRef<{ entry: CatalogEntry; x: number; y: number; free: boolean } | null>(null)
  const pointHandler = useRef(onPoint)
  const suppressClick = useRef(false)
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const filtered = CATALOG.filter((entry) => terms.length
    ? terms.every((term) => `${entry.label} ${entry.group} ${entry.type}`.toLowerCase().includes(term))
    : entry.group === group)
  const pages = Math.ceil(filtered.length / PAGE_SIZE)

  useLayoutEffect(() => { pointHandler.current = onPoint }, [onPoint])
  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), [])

  function finish(e: PointerEvent<HTMLButtonElement>, entry: CatalogEntry, canceled = false) {
    const gesture = drag.current
    if (!gesture || gesture.pointer !== e.pointerId) return
    drag.current = null
    cancelAnimationFrame(frame.current)
    frame.current = 0
    pendingPoint.current = null
    if (!gesture.moved) return
    suppressClick.current = true
    if (canceled) onCancel()
    else onPoint(entry, e.clientX, e.clientY, true, e.altKey)
  }

  return <section className="furniture-catalog" aria-label="Furniture catalog">
    <div className="catalog-header">
      <input type="search" aria-label="Search furniture" placeholder="Search furniture" value={query}
        onChange={(e) => { setQuery(e.target.value); setPage(0) }} />
      <div className="catalog-pages" aria-label="Catalog pages">
        <button aria-label="Previous furniture page" disabled={!page} onClick={() => setPage(page - 1)}>‹</button>
        <span>{pages ? `${page + 1} / ${pages}` : '0'}</span>
        <button aria-label="Next furniture page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>›</button>
      </div>
    </div>
    <div className="catalog-categories" role="group" aria-label="Furniture categories">
      {CATALOG_GROUPS.map((name) => <button key={name} aria-pressed={!terms.length && group === name}
        onClick={(e) => {
          setGroup(name); setQuery(''); setPage(0)
          e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }}>{name}</button>)}
    </div>
    {filtered.length ? <div className="catalog-grid">
      {filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((entry) => <button
        className="catalog-tile" key={catalogEntryKey(entry)} aria-pressed={armed === catalogEntryKey(entry)} data-furniture={entry.type}
        onPointerDown={(e) => {
          if (e.button !== 0 || drag.current) return
          suppressClick.current = false
          if (e.nativeEvent.isTrusted) e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
        }}
        onPointerMove={(e) => {
          const gesture = drag.current
          if (!gesture || gesture.pointer !== e.pointerId) return
          if (!gesture.moved && Math.hypot(gesture.x - e.clientX, gesture.y - e.clientY) < 7) return
          gesture.moved = true
          pendingPoint.current = { entry, x: e.clientX, y: e.clientY, free: e.altKey }
          if (!frame.current) frame.current = requestAnimationFrame(() => {
            frame.current = 0
            const point = pendingPoint.current
            pendingPoint.current = null
            if (point) pointHandler.current(point.entry, point.x, point.y, false, point.free)
          })
        }}
        onPointerUp={(e) => finish(e, entry)}
        onPointerCancel={(e) => finish(e, entry, true)}
        onLostPointerCapture={(e) => finish(e, entry, true)}
        onClick={(e) => { if (!suppressClick.current || e.detail === 0) onArm(entry); suppressClick.current = false }}>
        <Thumbnail entry={entry} library={library} />
        <span className="catalog-name">{entry.label}<span aria-hidden="true">+</span></span>
      </button>)}
    </div> : <p className="catalog-empty">No furniture matches “{query.trim()}”.</p>}
    <p className="catalog-instruction" role="status">{armed ? `Tap the floor to place ${CATALOG.find((entry) => catalogEntryKey(entry) === armed)?.label.toLowerCase()}` : 'Drag a piece onto the floor, or tap to place it.'}</p>
  </section>
}
