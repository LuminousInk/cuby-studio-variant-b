import * as THREE from 'three'
import { assetUrl, textureSetImage } from './materials'
import type { PaintFinish, SurfaceColor } from '../model/surfaceColor'
import { WALL_SURFACES } from '../model/wallFinish'

const recipes = {
  matte: { source: 'plaster', roughness: .88, normal: .16, tile: 2.1, depth: .58 },
  limewash: { source: 'limewash', roughness: .82, normal: .25, tile: 1.9, depth: 1.45 },
  venetian: { source: 'venetian', roughness: .42, normal: .19, tile: 1.8, depth: 1.1 },
  stucco: { source: 'stucco_exterior', roughness: .94, normal: .50, tile: 1.45, depth: 1.18 },
  stain: { source: 'white_oak_veneer', roughness: .63, normal: .42, tile: 1.1, depth: 1.35 },
} as const

const size = 256
let atlas: Promise<HTMLImageElement> | undefined
const grains = new Map<PaintFinish, Promise<{ preview: string; albedo: HTMLCanvasElement; normal: HTMLCanvasElement }>>()

function square() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  return canvas.getContext('2d', { willReadFrequently: true })!
}

export function paintGrain(finish: PaintFinish) {
  const existing = grains.get(finish)
  if (existing) return existing
  const { source, depth } = recipes[finish]
  const loaded = (async () => {
    const albedo = square(), normal = square()
    if (source === 'limewash' || source === 'venetian') {
      const texture = await (atlas ??= new THREE.ImageLoader().loadAsync(assetUrl('tex/wall-finishes.webp'))
        .catch((error) => { atlas = undefined; throw error }))
      const surface = WALL_SURFACES.indexOf(source)
      const x = (surface % 2) * 1536, y = Math.floor(surface / 2) * 512
      albedo.drawImage(texture, x, y, 512, 512, 0, 0, size, size)
      normal.drawImage(texture, x + 512, y, 512, 512, 0, 0, size, size)
    } else {
      await Promise.all(([['color', albedo], ['normal', normal]] as const).map(async ([channel, context]) => {
        const bitmap = await createImageBitmap(await textureSetImage(source, channel))
        context.drawImage(bitmap, 0, 0, size, size)
        bitmap.close()
      }))
    }

    // Use the actual relief and tonal pattern, while calibrating the
    // reflectance of each finish to the colour on the printed swatch.
    const pixels = albedo.getImageData(0, 0, size, size)
    const values = new Float32Array(size * size)
    let average = 0
    for (let i = 0; i < values.length; i++) {
      const p = i * 4
      average += values[i] = pixels.data[p] * .2126 + pixels.data[p + 1] * .7152 + pixels.data[p + 2] * .0722
    }
    average /= values.length
    const preview = square()
    const paper = preview.createImageData(size, size)
    for (let i = 0; i < values.length; i++) {
      const p = i * 4
      const offset = (values[i] - average) * depth
      paper.data[p] = paper.data[p + 1] = paper.data[p + 2] = 128 + offset * 3.2
      paper.data[p + 3] = 255
      pixels.data[p] = pixels.data[p + 1] = pixels.data[p + 2] = 246 + offset * .75
    }
    preview.putImageData(paper, 0, 0)
    albedo.putImageData(pixels, 0, 0)
    return { preview: preview.canvas.toDataURL('image/webp', .8), albedo: albedo.canvas, normal: normal.canvas }
  })().catch((error) => { grains.delete(finish); throw error })
  grains.set(finish, loaded)
  return loaded
}

type PaintMap = 'map' | 'normalMap' | 'roughnessMap' | 'metalnessMap'
type Appearance = Pick<THREE.MeshStandardMaterial, PaintMap | 'color' | 'normalScale' | 'roughness' | 'metalness'>
const mapKeys: PaintMap[] = ['map', 'normalMap', 'roughnessMap', 'metalnessMap']

function applyLook(material: THREE.MeshStandardMaterial, look: Appearance) {
  const flagsChanged = mapKeys.some((key) => !!material[key] !== !!look[key])
  for (const key of mapKeys) material[key] = look[key]
  material.color.copy(look.color)
  material.normalScale.copy(look.normalScale)
  material.roughness = look.roughness
  material.metalness = look.metalness
  if (flagsChanged) material.needsUpdate = true
}

export class SurfaceCoatings {
  private readonly originals = new Map<THREE.MeshStandardMaterial, Appearance>()
  private readonly loaded = new Map<PaintFinish, { map: THREE.Texture; normalMap: THREE.Texture }>()
  private readonly pending = new Set<PaintFinish>()
  private disposed = false
  private neutral?: { map: THREE.Texture; normalMap: THREE.Texture }

  constructor(private readonly refresh: () => void) {}

  private maps(finish: PaintFinish) {
    const loaded = this.loaded.get(finish)
    if (loaded) return loaded
    if (!this.pending.has(finish) && !this.disposed) {
      this.pending.add(finish)
      void paintGrain(finish).then(({ albedo, normal }) => {
        if (this.disposed) return
        const map = new THREE.CanvasTexture(albedo)
        map.colorSpace = THREE.SRGBColorSpace
        const normalMap = new THREE.CanvasTexture(normal)
        for (const texture of [map, normalMap]) {
          texture.name = 'Paint grain · ' + finish
          texture.wrapS = texture.wrapT = THREE.RepeatWrapping
          texture.repeat.setScalar(1 / recipes[finish].tile)
        }
        this.loaded.set(finish, { map, normalMap })
        this.refresh()
      }).catch(() => { /* Preserve the selected paint if a grain image cannot load. */ })
        .finally(() => this.pending.delete(finish))
    }
    if (!this.neutral) {
      const map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
      const normalMap = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)
      map.needsUpdate = normalMap.needsUpdate = true
      this.neutral = { map, normalMap }
    }
    return this.neutral
  }

  sync(active: ReadonlyMap<THREE.MeshStandardMaterial, SurfaceColor>) {
    for (const [material, original] of this.originals) {
      if (active.has(material)) continue
      applyLook(material, original)
      this.originals.delete(material)
    }
    for (const [material, paint] of active) {
      let original = this.originals.get(material)
      if (!original) {
        const { map, normalMap, roughnessMap, metalnessMap, roughness, metalness } = material
        original = { map, normalMap, roughnessMap, metalnessMap, roughness, metalness,
          color: material.color.clone(), normalScale: material.normalScale.clone() }
        this.originals.set(material, original)
      }
      const { roughness, normal } = recipes[paint.finish]
      const { map, normalMap } = this.maps(paint.finish)
      // Map presence stays stable while choosing colours and changing coatings.
      const definesChanged = !material.map || !material.normalMap
      material.map = map
      // The baked ribs in profiled metal are part of its shape. Preserve
      // their relief while the coating supplies finer albedo grain.
      const profiled = original.normalMap && /^(metal|panel|roof|roofCorrugated|standing-seam:|galvalume:)/.test(material.name)
      material.normalMap = profiled ? original.normalMap : normalMap
      material.color.set(paint.hex)
      material.roughness = roughness
      if (profiled) material.normalScale.copy(original.normalScale)
      else material.normalScale.setScalar(normal)
      material.metalness = 0
      if (definesChanged) material.needsUpdate = true
    }
  }

  originalColor(material: THREE.MeshStandardMaterial): string {
    return (this.originals.get(material)?.color ?? material.color).getHexString()
  }

  clear() {
    if (this.originals.size) this.sync(new Map())
  }

  dispose() {
    this.clear()
    this.disposed = true
    for (const { map, normalMap } of [...this.loaded.values(), ...(this.neutral ? [this.neutral] : [])]) {
      map.dispose()
      normalMap.dispose()
    }
    this.loaded.clear()
  }
}
