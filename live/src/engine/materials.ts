import { recipePalette } from '../furniture/recipePackages'
import { LA_REBUILD_STYLES } from '../model/homes/laRebuildStyles'
import { authoredZone, exteriorStyle } from '../model/exterior'
import type { Upgrades } from '../model/configuration'
import * as THREE from 'three'
import type { Finishes, FrameColor } from '../model/spec'
import { decodeOnWorker } from './assetDecodeClient'

// ---------------------------------------------------------------------------------------------
// Texture sets store color, normal, and ARM (AO, roughness, metal) in tex/<key>.bin.
// Builder geometry carries UVs in METRES, so every texture gets repeat = 1 / tileSize(m).
// ---------------------------------------------------------------------------------------------

import type { InteriorPalette, TexKey } from './finishTypes'
export type { InteriorPalette, TexKey } from './finishTypes'

export const TEXTILE_ALBEDO_MAX = 0.84

/** Limit textile reflectance in linear RGB while preserving the tint. */
export function capTextileAlbedo(color: THREE.Color): THREE.Color {
  const peak = Math.max(color.r, color.g, color.b)
  return peak > TEXTILE_ALBEDO_MAX ? color.multiplyScalar(TEXTILE_ALBEDO_MAX / peak) : color
}

/** real-world size (m) covered by one texture tile */
export const TEX_TILE: Record<TexKey, number> = {
  cedar: 2.4, oak_floor: 2.0, light_oak_floor: 2.0, walnut_veneer: 1.2, white_oak_veneer: 1.2, ash_veneer: 1.2,
  cedar_siding: 1.1, board_siding: 1.6, stucco_exterior: 1.8, stone_veneer: 2, board_concrete: 1.8,
  deck: 2.0, pebbles: 1.2, river_pebbles: 1.2, forest_ground: 2.0, mud_leaves: 2.0, stone_path: 2.5,
  concrete: 2.0, plaster: 2.0, travertine: 1.6, travertine_warm: 1.6, marble: 1.4, glazed_tile: 0.72, fabric_weave: 0.5, linen: 0.6,
  wool_weave: 0.36, saddle_leather: 0.30, cotton_percale: 0.11,
  jute: 0.8, grass: 2.5, leather: 0.6, boucle_detail: 0.15, desert_ground: 3, sandy_gravel: 1.5, gravel_light: 1.5, bark: 1.0,
}

export interface TexSet { map: THREE.Texture; normalMap: THREE.Texture | null; arm: THREE.Texture }

let assetBase = './assets/'
export function setAssetBase(base: string): void { assetBase = base }
export function assetUrl(rel: string): string { return assetBase + rel }

const images = new THREE.ImageLoader()
const channels = ['color', 'normal', 'arm'] as const
type TextureChannel = typeof channels[number]
const texturePacks = new Map<string, Promise<Map<TextureChannel, Blob>>>()

/** Read one original WebP from a material pack. Concurrent channels share the same download. */
export async function textureSetImage(key: string, channel: TextureChannel, base = assetBase): Promise<Blob> {
  const url = base + `tex/${key}.bin`
  let pack = texturePacks.get(url)
  if (!pack) {
    pack = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`Texture pack ${url} returned ${response.status}`)
      return response.arrayBuffer()
    }).then((buffer) => decodeOnWorker('pack', buffer)).then((parts) => {
      const entries = new Map<TextureChannel, Blob>()
      for (const [index, channel] of channels.entries()) {
        const part = parts[index]
        if (part) entries.set(channel, part)
      }
      return entries
    }).catch((error) => {
      if (texturePacks.get(url) === pack) texturePacks.delete(url)
      throw error
    })
    texturePacks.set(url, pack)
  }
  const image = (await pack).get(channel)
  if (!image) throw new Error(`Missing ${channel} in ${url}`)
  return image
}

async function loadTextureImage(path: string, url: string): Promise<HTMLImageElement> {
  const channel = /^tex\/([\w-]+)\/(color|normal|arm)\.webp$/.exec(path)
  if (!channel) return images.loadAsync(url)
  const blob = await textureSetImage(channel[1], channel[2] as TextureChannel, url.slice(0, -path.length))
  const src = URL.createObjectURL(blob)
  try {
    return await images.loadAsync(src)
  } finally {
    URL.revokeObjectURL(src)
  }
}

async function cropExteriorTile(atlas: HTMLImageElement, slot: number): Promise<ImageBitmap | HTMLCanvasElement> {
  const size = atlas.width / 4
  const x = slot % 4 * size, y = Math.floor(slot / 4) * size
  if (typeof createImageBitmap === 'function') {
    try {
      // ImageBitmap uploads ignore UNPACK_FLIP_Y_WEBGL. Match the canvas upload here.
      return await createImageBitmap(atlas, x, y, size, size, { imageOrientation: 'flipY' })
    } catch { /* Keep the canvas path for browsers that reject bitmap crops. */ }
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.getContext('2d')!.drawImage(atlas, x, y, size, size, 0, 0, size, size)
  return canvas
}

const textureFiles = new WeakMap<THREE.Texture, TextureFile>()
const files = new Map<string, TextureFile>()
const materialDependencies = new WeakMap<THREE.Material, THREE.Texture[]>()

export function setTextureDependencies(material: THREE.Material, textures: THREE.Texture[]): void {
  materialDependencies.set(material, textures)
}
const texCache = new Map<string, THREE.Texture>()
const groundTextureFolders = new Set([
  'coastal_turf', 'coastal_dry', 'coastal_rock', 'forest_ground', 'grass', 'desert_ground',
  'sandy_gravel', 'gravel_light', 'pebbles', 'river_pebbles', 'mud_leaves', 'stone_path', 'concrete',
])
let maxAniso = 8
let groundAniso = 8
let loading = 0

export function setMaxAnisotropy(n: number, ground = n): void {
  maxAniso = n
  groundAniso = ground
}

/** Pending image loads, including changes to finishes after the initial scene is shown. */
export function texturesPending(): number { return loading }

class TextureFile {
  private full: Promise<void> | null = null
  private image: HTMLImageElement | null = null
  private generation = 0
  private readonly textures = new Map<THREE.Texture, { onLoad?: (texture: THREE.Texture) => void; slot?: number }>()
  private crops = new Map<number, ReturnType<typeof cropExteriorTile>>()
  constructor(readonly path: string, readonly url: string) {}

  add(texture: THREE.Texture, onLoad?: (texture: THREE.Texture) => void, slot?: number): void {
    this.textures.set(texture, { onLoad, slot })
    if (this.image) void this.update(texture, this.image, onLoad, slot)
  }

  private async update(texture: THREE.Texture, atlas: HTMLImageElement, onLoad?: (texture: THREE.Texture) => void, slot?: number): Promise<void> {
    let image: HTMLImageElement | HTMLCanvasElement | ImageBitmap = atlas
    if (slot !== undefined) {
      let crop = this.crops.get(slot)
      if (!crop) this.crops.set(slot, crop = cropExteriorTile(atlas, slot))
      image = await crop
      if (this.image !== atlas) return
      texture.flipY = image instanceof HTMLCanvasElement
    }
    // WebGL texture storage is immutable after the preview's first upload.
    // Release it before changing dimensions, keeping the material's Texture reference.
    if (texture.image && texture.image !== image) texture.dispose()
    texture.image = image
    onLoad?.(texture)
    texture.needsUpdate = true
  }

  private async publish(image: HTMLImageElement): Promise<void> {
    const previous = this.crops
    this.crops = new Map()
    this.image = image
    try {
      await Promise.all([...this.textures].map(([texture, { onLoad, slot }]) => this.update(texture, image, onLoad, slot)))
    } finally {
      this.releaseCrops(previous)
    }
  }

  private releaseCrops(crops: typeof this.crops): void {
    for (const crop of crops.values()) void crop.then((image) => {
      if ('close' in image) image.close()
    }, () => {})
  }

  async preview(encoded: string): Promise<boolean> {
    if (this.full) { await this.full; return false }
    const generation = this.generation
    try {
      // CSP permits data: as an image source. ImageLoader never fetches the URI.
      const image = await images.loadAsync('data:image/webp;base64,' + encoded)
      if (generation !== this.generation || this.full) return false
      await this.publish(image)
      return generation === this.generation && !this.full
    } catch {
      return false
    }
  }

  load(encoded?: string): Promise<void> {
    if (!this.full) {
      const generation = this.generation
      loading++
      const fromFile = () => loadTextureImage(this.path, this.url)
      const image = encoded ? images.loadAsync('data:image/webp;base64,' + encoded).catch(fromFile) : fromFile()
      this.full = image.then((image) => {
        if (generation === this.generation) return this.publish(image)
      }).catch(() => {
        if (generation === this.generation) this.full = null
      }).finally(() => { loading-- })
    }
    return this.full
  }

  unload(): void {
    this.generation++
    this.full = null
    this.image = null
    this.releaseCrops(this.crops)
    this.crops = new Map()
    for (const texture of this.textures.keys()) {
      texture.dispose()
      texture.image = null
      texture.mipmaps = []
    }
  }
}

type TexturePreviews = Record<string, string | { full: string }>

/** Keep the samplers bound to reusable materials, and release decoded scene images. */
export function unloadSceneTextures(): void {
  for (const file of files.values()) file.unload()
  texturePacks.clear()
}

export function meshMaterialTextures(material: THREE.Material): THREE.Texture[] {
  return [...Object.values(material), ...(materialDependencies.get(material) ?? [])]
    .filter((value): value is THREE.Texture => value?.isTexture === true)
}

/** Each scene requests only files referenced by its meshes. */
export class SceneTextures {
  private readonly initial = new Map<TextureFile, Promise<void>>()
  private readonly upgrades = new Set<TextureFile>()
  private readonly previews: Promise<TexturePreviews>
  private opening = true

  constructor(home: string, private readonly signal: AbortSignal) {
    this.previews = /^[\w-]+$/.test(home)
      ? fetch(assetUrl(`previews/${home}.json`), { signal }).then((r) => r.ok ? r.json() : {}).catch(() => ({}))
      : Promise.resolve({})
  }

  private files(root: THREE.Object3D, frustum: THREE.Frustum | null = null): Set<TextureFile> {
    const materials = new Set<THREE.Material>()
    const add = (node: THREE.Object3D) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh || frustum && mesh.frustumCulled && !frustum.intersectsObject(mesh)) return
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material)
    }
    if (frustum) root.traverseVisible(add)
    else root.traverse(add)
    return this.materialFiles(materials)
  }

  private materialFiles(materials: Iterable<THREE.Material>): Set<TextureFile> {
    const used = new Set<TextureFile>()
    for (const material of materials) {
      for (const value of meshMaterialTextures(material)) {
        const file = textureFiles.get(value)
        if (file) used.add(file)
      }
    }
    return used
  }

  prepare(root: THREE.Object3D, frustum: THREE.Frustum | null = null, onFile?: (done: number, total: number) => void): Promise<void> {
    const files = [...this.files(root, frustum)]
    let done = 0
    return Promise.all(files.map((file) => {
      const work = this.request(file)
      return onFile ? work.then(() => onFile(++done, files.length)) : work
    })).then(() => undefined)
  }

  prepareMaterials(materials: Iterable<THREE.Material>): Promise<void> {
    return Promise.all([...this.materialFiles(materials)].map((file) => this.request(file))).then(() => undefined)
  }

  /** Upload opening maps independently so the first draw does not send them all at once. */
  *upload(root: THREE.Object3D, renderer: THREE.WebGLRenderer): Generator<void> {
    const maps = new Set<THREE.Texture>()
    root.traverseVisible((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh) return
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        for (const value of meshMaterialTextures(material)) {
          if (value.image && !value.isRenderTargetTexture) maps.add(value)
        }
      }
    })
    for (const map of maps) {
      renderer.initTexture(map)
      yield
    }
  }

  private request(file: TextureFile): Promise<void> {
    if (!this.opening) return file.load()
    let work = this.initial.get(file)
    if (!work) {
      work = this.previews.then(async (previews) => {
        if (this.signal.aborted) return
        const preview = previews[file.path]
        if (typeof preview === 'string' && await file.preview(preview)) this.upgrades.add(file)
        else if (!this.signal.aborted) await file.load(typeof preview === 'object' ? preview.full : undefined)
      })
      this.initial.set(file, work)
    }
    return work
  }

  openingFiles(): string[] { return [...this.initial.keys()].map((file) => file.path) }

  async refine(yieldWork: () => Promise<boolean>, root?: THREE.Object3D): Promise<void> {
    this.opening = false
    const offscreen = root ? [...this.files(root)].filter((file) => !this.initial.has(file)) : []
    this.initial.clear()
    // Start at most two full-size downloads/uploads per idle slice.
    const queue = [...this.upgrades, ...offscreen]
    this.upgrades.clear()
    for (let i = 0; i < queue.length && await yieldWork(); i += 2) {
      await Promise.all(queue.slice(i, i + 2).map((file) => file.load()))
    }
  }
}

/** One Texture per sampling transform and one decoded source image per URL. */
function tex(path: string, srgb: boolean, rep: number, rot: number, onLoad?: (t: THREE.Texture) => void, slot?: number): THREE.Texture {
  const url = assetUrl(path)
  const aniso = path.startsWith('tex/') && groundTextureFolders.has(path.split('/')[1]) ? groundAniso : maxAniso
  const key = `${url}|${srgb ? 's' : 'l'}|${rep.toFixed(4)}|${rot.toFixed(3)}|${aniso}|${slot ?? ''}`
  let t = texCache.get(key)
  if (!t) {
    t = new THREE.Texture()
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = aniso
    t.repeat.set(rep, rep)
    t.rotation = rot
    let file = files.get(url)
    if (!file) files.set(url, file = new TextureFile(path, url))
    file.add(t, onLoad, slot)
    textureFiles.set(t, file)
    texCache.set(key, t)
  }
  return t
}

export function assetTexture(path: string, srgb = true, tile = 1, onLoad?: (t: THREE.Texture) => void): THREE.Texture {
  return tex(path, srgb, 1 / tile, 0, onLoad)
}

export function texSet(key: TexKey, tile = TEX_TILE[key], rotate = 0, colorKey = key): TexSet {
  const rep = 1 / tile
  const u = (f: string) => `tex/${key}/${f}.webp`
  return { map: tex(`tex/${colorKey}/color.webp`, true, rep, rotate), normalMap: tex(u('normal'), false, rep, rotate), arm: tex(u('arm'), false, rep, rotate) }
}

export interface PbrOpts {
  colorTexture?: TexKey
  color?: THREE.ColorRepresentation
  roughness?: number
  metalness?: number
  normalScale?: number
  aoIntensity?: number
  envMapIntensity?: number
  tile?: number
  rotate?: number
  useRoughMap?: boolean
  physical?: boolean
  side?: THREE.Side
}

export function pbr(key: TexKey, o: PbrOpts = {}): THREE.MeshStandardMaterial {
  return pbrFromMaps(texSet(key, o.tile, o.rotate, o.colorTexture), o)
}

function pbrFromMaps(ts: TexSet, o: PbrOpts): THREE.MeshStandardMaterial {
  const params: THREE.MeshPhysicalMaterialParameters = {
    map: ts.map,
    normalMap: ts.normalMap,
    normalScale: new THREE.Vector2(o.normalScale ?? 1, o.normalScale ?? 1),
    aoMap: ts.arm,
    aoMapIntensity: o.aoIntensity ?? 0.8,
    roughnessMap: o.useRoughMap === false ? null : ts.arm,
    roughness: o.roughness ?? 1,
    metalness: o.metalness ?? 0,
    color: o.color ?? 0xffffff,
    envMapIntensity: o.envMapIntensity ?? 1,
    side: o.side ?? THREE.FrontSide,
  }
  const m = o.physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params)
  return m
}

export function solid(color: THREE.ColorRepresentation, roughness = 0.7, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
}

// ---------------------------------------------------------------------------------------------
// Procedural textures (generated once on a canvas): standing-seam metal grain, solar cells, etc.
// ---------------------------------------------------------------------------------------------

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d')!
  draw(g)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = maxAniso
  return t
}

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

let rugColor: THREE.CanvasTexture | undefined
function wovenRugColor(): THREE.CanvasTexture {
  if (rugColor) return rugColor
  const size = 256
  rugColor = canvasTex(size, size, (ctx) => {
    const image = ctx.getImageData(0, 0, size, size)
    const noise = rng(6231)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const stripe = Math.sin(2 * Math.PI * x / size) ** 10
      const heather = Math.sin(2 * Math.PI * (3 * x + 5 * y) / size)
      const thread = ((x + Math.floor(y / 2)) % 4 < 2 ? 9 : -10) * (y % 2 ? -1 : 1)
      const value = Math.round(226 - 21 * stripe + 6 * heather + thread + 24 * (noise() - 0.5))
      const i = 4 * (y * size + x)
      image.data.set([value, value, value, 255], i)
    }
    ctx.putImageData(image, 0, 0)
  })
  rugColor.repeat.setScalar(1 / 1.5)
  return rugColor
}

/** Fine directional roughness shared by brushed brass and stainless steel. */
function brushedMetalRoughness(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    const r = rng(7)
    g.fillStyle = 'rgb(255,150,0)'
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2400; i++) {
      const roughness = 120 + Math.floor(r() * 70)
      g.fillStyle = `rgba(255,${roughness},0,0.10)`
      const x = r() * 256, y = r() * 256
      g.fillRect(x, y, 1 + r() * 3, 8 + r() * 60)
    }
  }, false)
}

const sheetCache = new Map<string, TexSet>()

/** Paint, normals and packed AO/roughness for roll-formed sheet or welded membrane. */
type SheetSurface = 'wall' | 'panel' | 'roof' | 'membrane' | 'corrugated' | 'batten'

function sheetMaps(surface: SheetSurface): TexSet {
  const cached = sheetCache.get(surface)
  if (cached) return cached
  const size = 256
  const channels = [new Uint8ClampedArray(size * size * 4), new Uint8ClampedArray(size * size * 4), new Uint8ClampedArray(size * size * 4)]
  const r = rng(45)
  const panWidths = surface === 'membrane' ? 2 : 4
  const course = { wall: 0.42, panel: 0.96, roof: 0.46, membrane: 1.14, corrugated: 0.18, batten: 0.31 }[surface]
  const seamDepth = { wall: 0.32, panel: 0.19, roof: 0.37, membrane: 0.25, corrugated: 0.26, batten: 0.72 }[surface]
  const tileU = course * panWidths, tileV = surface === 'membrane' ? 5 : 6
  const phases = Array.from({ length: panWidths }, () => r() * Math.PI * 2)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = 4 * (y * size + x)
    const u = (x + 0.5) * panWidths / size, v = (y + 0.5) / size * Math.PI * 2
    const panel = Math.floor(u), across = u - panel
    const seam = across > 0.5 ? across - 1 : across
    // A batten has a flat face. Its 45 mm edges carry the relief and contact shadow.
    const fold = surface === 'corrugated' ? 0.5 + 0.5 * Math.cos(2 * Math.PI * across)
      : surface === 'batten' ? Math.exp(-Math.pow((Math.abs(seam) - 0.073) / 0.018, 2))
      : Math.exp(-Math.pow(seam / (surface === 'membrane' ? 0.028 : 0.027), 2))
    const wash = Math.sin(3 * u * Math.PI + Math.sin(v) * 0.5) + Math.sin(7 * u * Math.PI - 2 * v)
    const pan = Math.sin(phases[panel])
    const grain = r() - 0.5
    const relief = fold * seamDepth
    const metalRib = surface === 'wall' || surface === 'roof'
    const lip = metalRib ? 22 * Math.exp(-Math.pow((seam - 0.028) / 0.022, 2)) : 0
    const tint = 241 + pan * 3 + wash * 2 + grain * 3 + lip - relief * 94
    const profileNormal = surface === 'corrugated' ? Math.sin(2 * Math.PI * across) * 0.55 : Math.sign(seam) * relief * 1.5
    const nx = profileNormal + Math.sin(across * 6.283 + v) * 0.024 + grain * 0.018
    const length = Math.hypot(nx, 1)
    channels[0].set([tint, tint, tint, 255], i)
    channels[1].set([127.5 + nx * 127.5 / length, 127.5, 127.5 + 127.5 / length, 255], i)
    channels[2].set([255 - relief * 115, 223 + pan * 8 + wash * 5 + grain * 11, 0, 255], i)
  }
  const [map, normalMap, arm] = channels.map((data, i) => {
    const t = canvasTex(size, size, (g) => {
      const pixels = g.createImageData(size, size)
      pixels.data.set(data)
      g.putImageData(pixels, 0, 0)
    }, i === 0)
    t.repeat.set(1 / tileU, 1 / tileV)
    t.name = `${surface}-${['color', 'normal', 'arm'][i]}`
    return t
  })
  const maps = { map, normalMap, arm }
  sheetCache.set(surface, maps)
  return maps
}

/** Break up repeated maps and add the contact occlusion that low quality has no screen-space pass for. */
function weathered(m: THREE.MeshStandardMaterial, surface: 'wall' | 'roof' | 'ballast' | 'membrane'): THREE.MeshStandardMaterial {
  const wall = surface === 'wall'
  const ballast = surface === 'ballast'
  const membrane = surface === 'membrane'
  const position = 'varying vec3 vExteriorPosition;\n'
  const edge = wall ? 'varying vec2 vWallEdge;\n' : ''
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = position + edge + (wall ? 'attribute vec2 uv1;\n' : '') + shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      vExteriorPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
      ${wall ? 'vWallEdge = uv1;' : ''}`,
    )
    shader.fragmentShader = position + edge + shader.fragmentShader.replace(
      '#include <map_fragment>', `#include <map_fragment>
      vec3 p = vExteriorPosition;
      float macro = sin(dot(p, vec3(0.49, 0.56, 0.61))) * sin(dot(p, vec3(-0.74, 0.29, 0.45)));
      float mottling = sin(dot(p, vec3(1.81, -0.62, 1.13))) * sin(dot(p, vec3(1.02, 1.31, -1.29)));
      diffuseColor.rgb *= 1.0 + ${wall ? '0.10' : ballast ? '0.25' : '0.16'} * macro + ${ballast ? '0.095' : '0.032'} * mottling;
      ${membrane ? `
        float runoff = sin(dot(p.xz, vec2(2.7, 0.19)) + 1.15 * sin(p.z * 0.31));
        runoff = smoothstep(0.30, 0.96, runoff) * smoothstep(0.06, 0.92, 0.5 + macro * 0.5);
        diffuseColor.rgb *= 1.0 - 0.17 * runoff;
      ` : ''}
      ${wall ? `
        float baseContact = 1.0 - smoothstep(0.0, 0.34 + 0.12 * mottling, vWallEdge.x);
        float eaveContact = 1.0 - smoothstep(0.0, 0.21 + 0.06 * macro, vWallEdge.y);
        float eaveSeam = 1.0 - smoothstep(0.0, 0.075, vWallEdge.y);
        float contactAO = 1.0 - (0.23 + macro * 0.055) * baseContact - 0.12 * eaveContact - 0.105 * eaveSeam;
        diffuseColor.rgb *= contactAO;
      ` : ''}`,
    ).replace('#include <roughnessmap_fragment>', wall ? '#include <roughnessmap_fragment>'
      : '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + 0.09 * macro + 0.038 * mottling, 0.10, 1.0);'
        + (membrane ? '\nroughnessFactor = min(1.0, roughnessFactor + 0.11 * runoff);' : ''))
  }
  m.customProgramCacheKey = () => `exterior-${surface}`
  return m
}

function paintedSheet(surface: SheetSurface): THREE.MeshStandardMaterial {
  const { map, normalMap, arm } = sheetMaps(surface)
  const coating = { map, normalMap, roughnessMap: arm, aoMap: arm, color: '#343638', roughness: 0.49, metalness: 0.42 }
  const m = surface === 'membrane'
    ? new THREE.MeshStandardMaterial({ ...coating, color: '#93918a', roughness: 0.94, metalness: 0 })
    : new THREE.MeshPhysicalMaterial({ ...coating, anisotropy: 0.19, anisotropyRotation: Math.PI / 2, clearcoat: 0.16, clearcoatRoughness: 0.42 })
  return weathered(m, surface === 'wall' || surface === 'panel' ? 'wall' : surface === 'membrane' ? 'membrane' : 'roof')
}

function solarTex(): THREE.CanvasTexture {
  // one 1.0 x 1.7 m panel = 6 x 10 cells
  return canvasTex(384, 640, (g) => {
    g.fillStyle = '#0b0f16'
    g.fillRect(0, 0, 384, 640)
    const cw = 384 / 6, ch = 640 / 10
    for (let i = 0; i < 6; i++) for (let j = 0; j < 10; j++) {
      const x = i * cw, y = j * ch
      const grd = g.createLinearGradient(x, y, x + cw, y + ch)
      grd.addColorStop(0, '#141b28'); grd.addColorStop(1, '#0d121c')
      g.fillStyle = grd
      g.fillRect(x + 2, y + 2, cw - 4, ch - 4)
      g.strokeStyle = 'rgba(120,130,150,0.18)'
      g.lineWidth = 1
      for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + 2, y + (ch * k) / 4); g.lineTo(x + cw - 2, y + (ch * k) / 4); g.stroke() }
    }
  })
}

// ---------------------------------------------------------------------------------------------
// Finish catalogues (Cuby names)
// ---------------------------------------------------------------------------------------------

export const SIDING_FINISHES: Record<string, { label: string; tint: string; rough: number }> = {
  'natural-cedar': { label: 'Natural Cedar', tint: '#ffffff', rough: 1.0 },
  'smoked-oak': { label: 'Smoked Oak', tint: '#8d8478', rough: 1.0 },
  'charcoal': { label: 'Charcoal Stain', tint: '#3b3a39', rough: 1.0 },
  'weathered': { label: 'Weathered Cedar', tint: '#b9b4ab', rough: 1.0 },
  'arctic-white': { label: 'Arctic White', tint: '#fbf9f3', rough: 0.88 },
}
export const METAL_FINISHES: Record<string, { label: string; color: string; metal: number; rough: number }> = {
  'charcoal': { label: 'Charcoal', color: '#2a2c2e', metal: 0.55, rough: 0.48 },
  'graphite': { label: 'Graphite', color: '#3c4044', metal: 0.55, rough: 0.45 },
  'bronze': { label: 'Dark Bronze', color: '#3b3129', metal: 0.6, rough: 0.45 },
  'galvalume': { label: 'Galvalume', color: '#a7abad', metal: 0.85, rough: 0.38 },
  'sage': { label: 'Sage', color: '#5c6b5c', metal: 0.45, rough: 0.5 },
  'white': { label: 'Bone White', color: '#e6e2d8', metal: 0.35, rough: 0.5 },
}
// Zinc is the reflectance reference for unpainted Galvalume.
const GALVALUME_REFLECTANCE = new THREE.Color(0.808, 0.844, 0.865)
const LEATHER_TINT = '#e59f71'
const AUTHORED_CORRUGATED_ROOF = { color: '#737570', roughness: 0.62, metalness: 0.42 }
export const STUCCO_FINISHES: Record<string, { label: string; color: string }> = {
  'chalk': { label: 'Chalk', color: '#ebe7dd' },
  'sand': { label: 'Sand', color: '#d8c7aa' },
  'greige': { label: 'Greige', color: '#bdb6aa' },
  'fog': { label: 'Fog', color: '#c9ccc8' },
}
export const TRIM_FINISHES: Record<string, { label: string; color: string }> = {
  'black': { label: 'Black', color: '#313233' },
  'bronze': { label: 'Bronze', color: '#3a2f27' },
  'white': { label: 'White', color: '#ecebe6' },
}
export const DOOR_FINISHES: Record<string, { label: string; color: string; wood?: TexKey }> = {
  'black': { label: 'Black', color: '#1a1b1c' },
  'oak': { label: 'Oak', color: '#ffffff', wood: 'white_oak_veneer' },
  'rust': { label: 'Rust', color: '#7a3b22' },
  'sage': { label: 'Sage', color: '#55634f' },
  'cedar': { label: 'Cedar', color: '#efcda2', wood: 'cedar' },
}

export const INTERIOR_PALETTES: Record<string, InteriorPalette> = {
  'light-oak': {
    label: 'Light Oak & Limestone', floor: 'light_oak_floor', floorTint: '#ffffff', wall: '#efebe3', ceiling: '#f4f2ed',
    cabinet: 'white_oak_veneer', cabinetTint: '#f2e6d6', counter: 'marble', counterTint: '#ffffff', tile: 'travertine', tileTint: '#ffffff',
    fabric: '#e9e3d8', fabricAccent: '#7d8a6a', metal: '#b08d57', rug: '#d8ccb6',
  },
  'walnut': {
    label: 'Walnut & Travertine', floor: 'light_oak_floor', floorTint: '#d6d5d1', wall: '#ede5d9', ceiling: '#f1ece4',
    cabinet: 'walnut_veneer', cabinetTint: '#d9bd9e', counter: 'travertine_warm', counterTint: '#ffffff', tile: 'travertine_warm', tileTint: '#ffffff',
    fabric: '#ddd2c2', fabricAccent: '#8c5a3c', metal: '#9b7b4c', rug: '#c7b398',
  },
  'ash': {
    label: 'Ash & Slate', floor: 'light_oak_floor', floorTint: '#bdb7ad', wall: '#e3e2de', ceiling: '#eeeeeb',
    cabinet: 'ash_veneer', cabinetTint: '#d9d6d0', counter: 'concrete', counterTint: '#6f7174', tile: 'concrete', tileTint: '#5f6164',
    fabric: '#c9c7c2', fabricAccent: '#3f4a4f', metal: '#2c2c2c', rug: '#9e9a93',
  },
  'clay-oak': {
    label: 'Clay & Light Oak', floor: 'light_oak_floor', floorTint: '#f1deca', wall: '#e8d8c6', ceiling: '#f6eee5',
    cabinet: 'white_oak_veneer', cabinetTint: '#e2c097', counter: 'marble', counterTint: '#fff9ef', tile: 'travertine', tileTint: '#fffaf4',
    fabric: '#ebe1d3', fabricAccent: '#9b6047', metal: '#ab885b', rug: '#d5c3ac',
  },
}

export const interiorPalette = (id: string): InteriorPalette =>
  LA_REBUILD_STYLES.find((style) => style.id === id)?.palette ?? recipePalette(id) ?? INTERIOR_PALETTES[id] ?? INTERIOR_PALETTES['light-oak']

export const FRAME_COLORS: Record<FrameColor, string> = { black: '#121314', bronze: '#3a2f27', white: '#ecebe6', wood: '#8a6a4a' }

// ---------------------------------------------------------------------------------------------
// The library: one shared instance of every architectural material, mutated when finishes change.
// ---------------------------------------------------------------------------------------------

export type ArchMat =
  | 'siding' | 'board' | 'batten' | 'metal' | 'stucco' | 'stone' | 'panel' | 'boardConcrete' | 'concrete' | 'foundation'
  | 'roof' | 'roofMembrane' | 'roofGravel' | 'roofCorrugated' | 'fascia' | 'soffit' | 'soffitWhite' | 'trim' | 'frame' | 'glass' | 'door' | 'garage' | 'post'
  | 'deck' | 'deckIpe' | 'pavers' | 'gutter' | 'solar' | 'solarFrame' | 'railing'
  | 'wallInt' | 'ceiling' | 'floorWood' | 'floorTile' | 'floorStone' | 'floorCarpet' | 'baseboard' | 'stair'
  | 'cabinet' | 'counter' | 'tile' | 'fabric' | 'sofaFabric' | 'fabricAccent' | 'brass' | 'rug' | 'linen' | 'chrome' | 'blackMetal'
  | 'porcelain' | 'mirror' | 'glow' | 'lampShade' | 'mattress' | 'wood' | 'woodDark' | 'leaf' | 'soil' | 'ceramic'
  | 'leather' | 'stainless'

/** materials that live indoors: they get much less sky light (no real GI in raster mode) */
export const INTERIOR_MATS: ArchMat[] = ['wallInt', 'ceiling', 'floorWood', 'floorTile', 'floorStone', 'floorCarpet', 'baseboard', 'stair',
  'cabinet', 'counter', 'tile', 'fabric', 'sofaFabric', 'fabricAccent', 'linen', 'rug', 'mattress', 'wood', 'woodDark', 'leather', 'porcelain', 'ceramic', 'lampShade']

const SHELL_MATS: ArchMat[] = ['siding', 'board', 'metal', 'stucco', 'stone', 'panel', 'boardConcrete', 'foundation',
  'roof', 'roofMembrane', 'roofGravel', 'roofCorrugated', 'fascia', 'soffit', 'soffitWhite', 'trim', 'frame', 'glass',
  'door', 'garage', 'post', 'gutter', 'solar', 'solarFrame', 'railing', 'deck', 'pavers']

/** Remove the window LTC loop from shaders that only shade outdoor surfaces. */
export function withoutWindowLighting(lights: string): string {
  return lights.replace(/^#if \( NUM_RECT_AREA_LIGHTS > 0 \) && defined\( RE_Direct_RectArea \)[\s\S]*?^#endif/m, '')
}

function excludeRoomLights(material: THREE.MeshStandardMaterial, moonlight?: THREE.Uniform<number>): void {
  const compile = material.onBeforeCompile.bind(material)
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    // All point lights are room practicals. Exterior fixtures use spots.
    let lights = withoutWindowLighting(THREE.ShaderChunk.lights_fragment_begin).replace(
      '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )',
      '#if 0 // room practicals do not illuminate the exterior shell',
    )
    if (moonlight) {
      shader.uniforms.uMoonlight = moonlight
      shader.fragmentShader = 'uniform float uMoonlight;\n' + shader.fragmentShader
      lights = lights.replace('getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight );\ndirectLight.color *= uMoonlight;')
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lights)
  }
  material.customProgramCacheKey = () => key + (moonlight ? '-roof-edge' : '-shell')
}

/** A fine second lobe of the plaster scan, filtered by the texture mip at viewing distance. */
export function listingPlaster(material: THREE.MeshStandardMaterial): void {
  material.customProgramCacheKey = () => 'listing-plaster'
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps
      .replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale;
        vec2 sweep = mat2(0.94, 0.34, -0.34, 0.94) * vNormalMapUv * 5.6 + vec2(0.37, 0.19);
        mapN.xy += (texture2D(normalMap, sweep).xy * 2.0 - 1.0) * vec2(0.19, 0.12);`))
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifdef USE_ROUGHNESSMAP
          float trowel = texture2D(roughnessMap, vRoughnessMapUv * vec2(3.4, 6.8) + 0.28).g;
          roughnessFactor = clamp(roughnessFactor + 0.28 * (trowel - 0.65), 0.3, 1.0);
        #endif`)
  }
}

export function copyPhysicalFinish(source: THREE.MeshStandardMaterial, target: THREE.MeshPhysicalMaterial): void {
  THREE.MeshStandardMaterial.prototype.copy.call(target, source)
  target.defines = { STANDARD: '', PHYSICAL: '' }
  target.needsUpdate = true
}

function listingMillwork(material: THREE.MeshStandardMaterial): void {
  material.customProgramCacheKey = () => 'listing-millwork'
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      // Routed edges have a smoother finish than the face grain. Use the
      // existing bevel normals so the change stays on the machined edge.
      #ifndef FLAT_SHADED
        float easedEdge = smoothstep(0.025, 0.19, length(fwidth(vNormal)));
        roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.42), easedEdge * 0.68);
      #endif
    `)
  }
}

function listingKitchenCounter(material: THREE.MeshStandardMaterial): void {
  material.customProgramCacheKey = () => 'listing-kitchen-counter'
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      // A honed surface retains the normal and roughness texture without
      // resolving a sharp image of the window or sun.
      roughnessFactor = mix(0.63, 0.90, roughnessFactor);
    `).replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      reflectedLight.directSpecular *= 0.62;
      float lightPeak = max(max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g), reflectedLight.directDiffuse.b);
      reflectedLight.directDiffuse /= 1.0 + 1.40 * max(lightPeak - 0.11, 0.0);
    `)
  }
}

function setListingFinish(material: THREE.MeshStandardMaterial, finish?: typeof listingPlaster): void {
  if (finish) finish(material)
  else {
    material.onBeforeCompile = THREE.Material.prototype.onBeforeCompile
    material.customProgramCacheKey = THREE.Material.prototype.customProgramCacheKey
  }
  material.needsUpdate = true
}

const exteriorRecipes: Record<string, { source: TexKey | number; tile: number; height?: number; rotate?: number; normalScale: number; roughness?: number; metalness?: number; useRoughMap?: boolean; clearcoat?: number; anisotropy?: number }> = {
  cedar: { source: 'cedar_siding', tile: 1.1, normalScale: 1.05, roughness: 0.87, clearcoat: 0.14, anisotropy: 0.14 },
  charred: { source: 'cedar_siding', tile: 0.94, normalScale: 1.23, clearcoat: 0.08 },
  oak: { source: 'oak_floor', tile: 1.8, rotate: Math.PI / 2, normalScale: 0.73, roughness: 0.81, clearcoat: 0.24, anisotropy: 0.22 },
  ipe: { source: 'deck', tile: 1.22, normalScale: 0.8, roughness: 0.79, clearcoat: 0.2, anisotropy: 0.15 },
  'standing-seam': { source: 0, tile: 1.74, height: 3.5, normalScale: 0.85, roughness: 0.67, metalness: 0.22, useRoughMap: false },
  galvalume: { source: 1, tile: 1.05, height: 2.2, normalScale: 0.75, roughness: 0.8, metalness: 1 },
  corten: { source: 2, tile: 2.6, height: 1.9, normalScale: 0.65, roughness: 1, metalness: 0.12 },
  stucco: { source: 'stucco_exterior', tile: 1.8, normalScale: 0.42 },
  limewash: { source: 3, tile: 1.5, normalScale: 0.49 },
  batten: { source: 8, tile: 1.22, height: 1.85, normalScale: 0.9 },
  shiplap: { source: 7, tile: 1.6, normalScale: 0.72 },
  'red-brick': { source: 4, tile: 1.42, normalScale: 1.46, roughness: 0.88 },
  'white-brick': { source: 5, tile: 1.28, normalScale: 1.21, roughness: 0.94 },
  ledgestone: { source: 'stone_veneer', tile: 2.0, normalScale: 0.68 },
  ashlar: { source: 6, tile: 1.96, normalScale: 0.83 },
  concrete: { source: 'board_concrete', tile: 1.8, rotate: Math.PI / 2, normalScale: 0.8 },
  ribbed: { source: 1, tile: 0.57, height: 2.2, normalScale: 0.9, roughness: 0.67, metalness: 0.08, useRoughMap: false },
}

function exteriorTile(slot: number, channel: string, tile: number, height: number): THREE.Texture {
  // Crop each repeatable tile before upload so wrapping and mipmaps never sample its neighbours.
  const texture = tex(`tex/exterior-${channel}.webp`, channel === 'color', 1 / tile, 0, undefined, slot)
  texture.repeat.y = 1 / height
  return texture
}

const authoredMaterialKeys = { siding: 'siding', board: 'board', batten: 'batten', metal: 'metal', panel: 'panel', stucco: 'stucco', stone: 'stone', concrete: 'boardConcrete' } as const

export class MaterialLibrary {
  readonly m = {} as Record<ArchMat, THREE.MeshStandardMaterial>
  finishes: Finishes | null = null
  readonly physicalGlass: THREE.MeshPhysicalMaterial
  readonly windowRoomSide = new THREE.Uniform(false)
  private readonly wovenRug = wovenRugColor()
  private readonly floorGrain = new THREE.Uniform(1)
  private readonly floorAlbedo = new THREE.Uniform(new THREE.Color(1, 1, 1))
  private readonly floorSource = new THREE.Uniform(new THREE.Color(1, 1, 1))
  private listingFloor = false
  private recipeLeather?: THREE.MeshPhysicalMaterial
  private listingTextiles?: Record<'fabric' | 'fabricAccent' | 'leather', THREE.MeshPhysicalMaterial>
  private readonly moonlightOnRoofEdges = new THREE.Uniform(1)

  setRoofMoonlight(moon: boolean): void {
    this.moonlightOnRoofEdges.value = moon ? 0.42 : 1
  }

  prepareBatten(): void {
    if (this.m.batten) return
    const { map, normalMap, arm } = sheetMaps('batten')
    const finish = SIDING_FINISHES[this.finishes?.siding ?? ''] ?? SIDING_FINISHES['natural-cedar']
    const material = weathered(solid(finish.tint, finish.rough, 0, { map, normalMap, aoMap: arm, aoMapIntensity: 0.65 }), 'wall')
    material.shadowSide = THREE.DoubleSide
    excludeRoomLights(material)
    this.m.batten = material
  }

  prepareIpeDeck(): void {
    if (this.m.deckIpe) return
    const material = pbr('deck', { rotate: Math.PI / 2, color: '#b5a18e' })
    excludeRoomLights(material)
    this.m.deckIpe = material
  }

  constructor(realtimeGlass = false) {
    const m = this.m
    m.siding = weathered(pbr('cedar_siding', { normalScale: 0.9, aoIntensity: 0.8 }), 'wall')
    m.board = weathered(pbr('board_siding', { normalScale: 0.78, aoIntensity: 0.8 }), 'wall')
    m.metal = paintedSheet('wall')
    m.stucco = weathered(pbr('stucco_exterior', { color: '#ebe7dd', normalScale: 0.45, roughness: 0.97, aoIntensity: 0.45 }), 'wall')
    m.stone = weathered(pbr('stone_veneer', { normalScale: 0.55, aoIntensity: 0.7 }), 'wall')
    m.panel = paintedSheet('panel')
    m.boardConcrete = weathered(pbr('board_concrete', { rotate: Math.PI / 2, normalScale: 0.8, aoIntensity: 0.6 }), 'wall')
    m.concrete = pbr('concrete', { color: '#bdbab3', tile: 2.5 })
    m.foundation = pbr('concrete', { color: '#8f8d88', tile: 2.5 })
    m.roof = paintedSheet('roof')
    m.roofMembrane = paintedSheet('membrane')
    m.roofGravel = weathered(pbr('gravel_light', { color: '#ede8dc', tile: 1.10, normalScale: 0.75, aoIntensity: 0.6 }), 'ballast')
    m.roofCorrugated = paintedSheet('corrugated')
    m.roofCorrugated.setValues(AUTHORED_CORRUGATED_ROOF)
    m.fascia = solid('#1d1e20', 0.55, 0.5)
    m.soffit = pbr('cedar_siding', { rotate: Math.PI / 2, normalScale: 0.65 })
    m.soffitWhite = pbr('plaster', { color: '#f4f2ed', normalScale: 0.15, tile: 3, aoIntensity: 0.3 })
    m.trim = solid(TRIM_FINISHES.black.color, 0.5)
    m.frame = new THREE.MeshPhysicalMaterial({ color: '#17191a', roughness: 0.29, metalness: 0.51, clearcoat: 0.32, clearcoatRoughness: 0.23 })
    const glass = new THREE.MeshPhysicalMaterial({
      color: '#f1f6f5', roughness: 0.044, metalness: 0, transmission: 0.96, thickness: 0.012, ior: 1.5,
      envMapIntensity: 1.65, side: THREE.DoubleSide, specularIntensity: 1, attenuationColor: new THREE.Color('#e4eeeb'), attenuationDistance: 0.45,
    })
    this.physicalGlass = glass.clone()
    glass.roughness = 0.022
    glass.ior = 1.52
    if (realtimeGlass) {
      // For thin architectural panes, composite the foreground reflection directly over
      // the opaque scene. This avoids three.js' second render of every opaque object.
      glass.transmission = 0
      glass.transparent = true
      glass.depthWrite = false
      glass.forceSinglePass = true
      glass.premultipliedAlpha = true
    }
    m.glass = glass
    m.door = solid('#1a1b1c', 0.45, 0.2)
    m.garage = solid('#2a2c2e', 0.45, 0.5)
    m.post = solid(TRIM_FINISHES.black.color, 0.5)
    m.deck = pbr('cedar', { rotate: Math.PI / 2, tile: 2.4, color: '#c9b39a' })
    m.pavers = pbr('stone_path', { tile: 2.6, color: '#d6d2ca' })
    m.gutter = solid('#1f2022', 0.45, 0.6)
    {
      // textured module glass: a soft sky sheen rather than a mirror (a mirror finish sparkled with HDRI clouds and
      // aliased into white blotches at roof distance); anisotropic filtering keeps the cell grid from moiréing
      const t = solarTex()
      t.anisotropy = 8
      m.solar = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.3, metalness: 0.15, clearcoat: 0.55, clearcoatRoughness: 0.2, envMapIntensity: 0.85 })
    }
    m.solarFrame = solid('#9ea3a8', 0.35, 0.9)
    m.railing = solid(TRIM_FINISHES.black.color, 0.5)
    // interior
    m.wallInt = pbr('plaster', { color: '#efebe3', normalScale: 0.25, tile: 3, aoIntensity: 0.4 })
    m.ceiling = pbr('plaster', { color: '#f4f2ed', normalScale: 0.15, tile: 3, aoIntensity: 0.3 })
    // The first solid face along the light ray should cast at a shell join, including the outer cladding.
    for (const key of [
      'roof', 'roofMembrane', 'roofGravel', 'ceiling', 'soffit', 'wallInt',
      'siding', 'board', 'metal', 'stucco', 'stone', 'panel', 'boardConcrete',
    ] as const) m[key].shadowSide = THREE.DoubleSide
    const oak = pbr('light_oak_floor', {
      physical: true, tile: 2.0, roughness: 0.57, normalScale: 0.35, aoIntensity: 0.4,
    }) as THREE.MeshPhysicalMaterial
    oak.specularIntensity = 0.52
    oak.specularColor.set('#fff2e0')
    oak.onBeforeCompile = (shader) => {
      shader.uniforms.uFloorGrain = this.floorGrain
      shader.uniforms.uFloorAlbedo = this.floorAlbedo
      shader.uniforms.uFloorSource = this.floorSource
      shader.fragmentShader = `
        uniform float uFloorGrain;
        uniform vec3 uFloorAlbedo, uFloorSource;
        ${shader.fragmentShader}`.replace('#include <map_fragment>', `
        #include <map_fragment>
        #ifdef USE_MAP
          diffuseColor.rgb = max(vec3(0.0), uFloorAlbedo + uFloorGrain * (diffuseColor.rgb - uFloorSource));
        #endif
      `)
      if (this.listingFloor) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          #if defined(USE_MAP)
            // The albedo scan already encodes the board joints. Following it
            // keeps the roughness variation aligned with the installed planks.
            float oakTone = dot(diffuseColor.rgb - uFloorAlbedo, vec3(0.2126, 0.7152, 0.0722));
            roughnessFactor = clamp(roughnessFactor - 0.62 * oakTone, 0.18, 1.0);
          #endif
        `)
      }
    }
    oak.customProgramCacheKey = () => this.listingFloor ? 'floor-grain-listing' : 'floor-grain'
    m.floorWood = oak
    m.floorTile = pbr('travertine', { tile: 1.6, roughness: 0.75, normalScale: 0.55 })
    m.floorStone = pbr('travertine_warm', { tile: 1.6, roughness: 0.7, normalScale: 0.55 })
    m.floorCarpet = pbr('jute', { tile: 0.8 })
    m.baseboard = solid('#eeeae2', 0.6)
    // Include the sun-facing envelope in the depth map. Its back faces alone leave the filter
    // sampling past roof joins and opening edges, especially on the coarse phone shadow map.
    for (const key of [
      'siding', 'board', 'metal', 'stucco', 'stone', 'panel', 'boardConcrete', 'wallInt',
      'roof', 'roofMembrane', 'roofGravel', 'fascia', 'soffit', 'ceiling', 'frame', 'trim', 'door', 'garage',
    ] as const) m[key].shadowSide = THREE.DoubleSide
    m.stair = pbr('white_oak_veneer', { tile: 1.2 })
    m.cabinet = pbr('white_oak_veneer', { tile: 1.2, color: '#f2e6d6' })
    m.counter = pbr('marble', { tile: 1.4, roughness: 0.51, normalScale: 0.55 })
    m.tile = pbr('travertine', { tile: 1.2 })
    m.fabric = pbr('fabric_weave', { color: '#e9e3d8', tile: 0.36, roughness: 1, normalScale: 0.55, aoIntensity: 0.28 })
    const sofaFabric = pbr('fabric_weave', {
      physical: true, color: '#e9e3d8', tile: 1 / 7, roughness: 0.9, normalScale: 0.48, aoIntensity: 0.24,
    }) as THREE.MeshPhysicalMaterial
    sofaFabric.sheen = 0.22
    sofaFabric.sheenRoughness = 0.83
    sofaFabric.sheenColor.copy(sofaFabric.color)
    m.sofaFabric = sofaFabric
    m.fabricAccent = pbr('fabric_weave', { color: '#7d8a6a', tile: 0.32, roughness: 1, normalScale: 0.6, aoIntensity: 0.3 })
    // Pair neutral woven albedo with the linen's finer physical surface maps.
    m.linen = pbr('linen', { colorTexture: 'fabric_weave', color: '#f6f3ee', tile: 0.35, roughness: 1, normalScale: 0.32, aoIntensity: 0.22 })
    m.rug = pbr('jute', { color: '#d8ccb6', tile: 1.5, normalScale: 0.66, aoIntensity: 0.55 })
    m.rug.map = this.wovenRug
    const brushedRoughness = brushedMetalRoughness()
    m.brass = solid('#b08d57', 0.52, 1, { roughnessMap: brushedRoughness })
    m.chrome = solid('#d8dadc', 0.30, 1)
    m.blackMetal = solid('#151515', 0.45, 0.7)
    m.porcelain = solid('#f4f3ef', 0.18, 0, { envMapIntensity: 1.2 })
    m.mirror = solid('#ffffff', 0.02, 1)
    m.glow = solid('#000000', 1, 0, { emissive: new THREE.Color('#ffd9a8'), emissiveIntensity: 2.5 })
    m.lampShade = pbr('linen', { colorTexture: 'fabric_weave', color: '#f1e9dc', tile: 0.35, normalScale: 0.25, aoIntensity: 0.2, side: THREE.DoubleSide })
    m.lampShade.emissiveMap = m.lampShade.map
    m.lampShade.emissive.set('#ffcf94')
    m.lampShade.emissiveIntensity = 0
    m.mattress = pbr('fabric_weave', { color: '#f6f4ef', tile: 0.3, normalScale: 0.45, aoIntensity: 0.25 })
    capTextileAlbedo(m.linen.color)
    capTextileAlbedo(m.mattress.color)
    m.wood = pbr('white_oak_veneer', { tile: 0.85, roughness: 0.66, normalScale: 0.45 })
    m.woodDark = pbr('walnut_veneer', { tile: 0.85, roughness: 0.7, normalScale: 0.5 })
    m.leaf = solid('#4f6b3a', 0.7, 0, { side: THREE.DoubleSide })
    m.soil = pbr('mud_leaves', { tile: 1.5, color: '#7a6a5a' })
    m.ceramic = solid('#e8e2d6', 0.55, 0)
    m.leather = pbr('leather', { color: LEATHER_TINT, tile: 0.38, roughness: 0.58, normalScale: 0.45, aoIntensity: 0.18 })
    m.stainless = solid('#c9ccce', 0.52, 1, { roughnessMap: brushedRoughness })
    const edges: ArchMat[] = ['fascia', 'gutter', 'soffit', 'soffitWhite']
    for (const key of SHELL_MATS) excludeRoomLights(m[key], edges.includes(key) ? this.moonlightOnRoofEdges : undefined)
    for (const [k, mat] of Object.entries(m)) mat.name = k
    for (const k of INTERIOR_MATS) m[k].envMapIntensity = 0.32
  }

  private readonly exteriorMaterials = new Map<string, THREE.MeshStandardMaterial>()

  exterior(value: string): THREE.MeshStandardMaterial {
    const zone = authoredZone(value)
    if (zone === 'batten') this.prepareBatten()
    if (zone) return this.m[authoredMaterialKeys[zone]]
    const cached = this.exteriorMaterials.get(value)
    if (cached) return cached
    const finish = exteriorStyle(value)
    if (!finish) return this.m.siding
    const recipe = exteriorRecipes[finish.style.id]
    const { source, tile, height = tile } = recipe
    const options = { ...recipe, color: finish.tone.tint, aoIntensity: 0.7, physical: recipe.clearcoat !== undefined }
    let material: THREE.MeshStandardMaterial
    if (typeof source === 'number') {
      const channel = (name: string) => exteriorTile(source, name, tile, height)
      material = pbrFromMaps({ map: channel('color'), normalMap: channel('normal'), arm: channel('arm') }, options)
    } else {
      material = pbr(source, options)
    }
    if (material instanceof THREE.MeshPhysicalMaterial) {
      material.clearcoat = recipe.clearcoat ?? 0
      material.clearcoatRoughness = 0.41
      material.anisotropy = recipe.anisotropy ?? 0
      material.anisotropyRotation = Math.PI / 2
    }
    material.shadowSide = THREE.DoubleSide
    material.name = value
    weathered(material, 'wall')
    excludeRoomLights(material)
    this.exteriorMaterials.set(value, material)
    return material
  }

  clearExteriorMaterials(): void {
    for (const material of this.exteriorMaterials.values()) material.dispose()
    this.exteriorMaterials.clear()
  }

  private backsplash: THREE.MeshStandardMaterial | null = null
  private kitchenMaterials: Record<'cabinet' | 'counter' | 'tile', THREE.MeshStandardMaterial> | null = null

  get paintCabinets(): THREE.MeshStandardMaterial[] {
    return this.kitchenMaterials ? [this.m.cabinet, this.kitchenMaterials.cabinet] : [this.m.cabinet]
  }

  get kitchenCounter(): THREE.MeshStandardMaterial { return this.kitchenMaterials?.counter ?? this.m.counter }

  /** the material set handed to furniture generators */
  furn(kitchen = false, tiled = false): import('../furniture/kit').FurnMats {
    const m = this.m
    if ((tiled || kitchen) && !this.backsplash) {
      this.backsplash = pbr('glazed_tile', { roughness: 0.68, normalScale: 0.38, aoIntensity: 0.46, envMapIntensity: 0.32 })
      this.backsplash.name = 'tile'
      this.backsplash.color.copy(m.tile.color)
    }
    if (kitchen && !this.kitchenMaterials) {
      const counter = m.counter.clone()
      counter.roughness = 0.45
      this.kitchenMaterials = { cabinet: m.cabinet.clone(), counter, tile: this.backsplash!.clone() }
      if (this.listingFloor) {
        listingKitchenCounter(counter)
        listingMillwork(this.kitchenMaterials.cabinet)
      }
    }
    return {
      fabric: m.fabric, sofaFabric: m.sofaFabric, fabricAccent: m.fabricAccent, linen: m.linen, mattress: m.mattress, leather: m.leather,
      wood: m.wood, woodDark: m.woodDark, cabinet: m.cabinet, counter: m.counter, tile: tiled ? this.backsplash! : m.tile, brass: m.brass,
      chrome: m.chrome, blackMetal: m.blackMetal, porcelain: m.porcelain, glass: m.glass, mirror: m.mirror,
      ceramic: m.ceramic, rug: m.rug, ...this.interiorFixtures, glow: m.glow, lampShade: m.lampShade, leaf: m.leaf, soil: m.soil, stainless: m.stainless,
      ...(this.listingFloor ? this.listingTextiles : this.recipeLeather && this.finishes && recipePalette(this.finishes.interior)
        ? { leather: this.recipeLeather } : null), ...(kitchen ? this.kitchenMaterials : null),
    }
  }

  applyFinishes(f: Finishes, upgrades: Upgrades = {}, authoredRoof = f.roof): void {
    this.finishes = f
    const m = this.m
    const sd = SIDING_FINISHES[f.siding] ?? SIDING_FINISHES['natural-cedar']
    for (const k of ['siding', 'board', 'soffit'] as const) {
      m[k].color.set(sd.tint)
      m[k].roughness = sd.rough
    }
    if (m.batten) {
      m.batten.color.set(sd.tint)
      m.batten.roughness = sd.rough
    }
    const mt = METAL_FINISHES[f.metal] ?? METAL_FINISHES.charcoal
    for (const k of ['metal', 'panel', 'garage'] as const) {
      // painted panels (charcoal, graphite, bronze, sage, white) are a dielectric coat over steel: mostly diffuse, so
      // they keep their colour under a bright sky instead of mirroring it; only bare galvalume reads as metal
      m[k].color.set(mt.metal >= 0.8 ? GALVALUME_REFLECTANCE : mt.color)
      m[k].metalness = mt.metal >= 0.8 ? 1 : 0.12
      m[k].roughness = mt.rough
      if (mt.metal < 0.8) {
        if (k !== 'garage') {
          const { r, g, b } = m[k].color
          const reflectance = 0.2126 * r + 0.7152 * g + 0.0722 * b
          if (reflectance < 0.04) m[k].color.multiplyScalar(0.04 / reflectance)
        }
        // satin coil coating: without this the near-mirror sheen reflected the bright horizon of the physical sky and
        // washed charcoal/graphite walls out to light grey
        const pm = m[k] as THREE.MeshPhysicalMaterial
        pm.roughness = Math.max(mt.rough, 0.62); pm.roughnessMap = null; pm.envMapIntensity = 0.55
        if (pm.isMeshPhysicalMaterial) { pm.clearcoat = 0; pm.anisotropy = 0 }
        pm.needsUpdate = true
      }
    }
    const rf = METAL_FINISHES[f.roof] ?? METAL_FINISHES.charcoal
    m.roof.color.set(rf.metal >= 0.8 ? GALVALUME_REFLECTANCE : rf.color)
    m.roof.metalness = rf.metal >= 0.8 ? 1 : 0.15
    m.roof.roughness = rf.rough
    m.roofCorrugated.setValues(f.roof === authoredRoof ? AUTHORED_CORRUGATED_ROOF : {
      color: m.roof.color, roughness: Math.max(0.58, rf.rough), metalness: m.roof.metalness,
    })
    m.roofMembrane.color.set('#a5a39d').lerp(m.roof.color, 0.31)
    m.roofGravel.color.set('#ede8dc').lerp(m.roof.color, 0.12)
    m.fascia.color.set(rf.color).multiplyScalar(0.8)
    m.gutter.color.set(rf.color).multiplyScalar(0.85)
    const st = STUCCO_FINISHES[f.stucco] ?? STUCCO_FINISHES.chalk
    m.stucco.color.set(st.color)
    const tr = TRIM_FINISHES[f.trim] ?? TRIM_FINISHES.black
    m.trim.color.set(tr.color)
    m.post.color.set(tr.color)
    m.railing.color.set(tr.color)
    const woodFrame = f.frames === 'wood'
    m.frame.color.set(woodFrame ? '#ead5b9' : FRAME_COLORS[f.frames] ?? FRAME_COLORS.black)
    m.frame.metalness = woodFrame ? 0 : 0.38
    m.frame.roughness = woodFrame ? 0.67 : 0.36
    swapTex(m.frame, woodFrame ? 'white_oak_veneer' : null)
    const dr = DOOR_FINISHES[f.door] ?? DOOR_FINISHES.black
    m.door.color.set(dr.color)
    m.door.metalness = dr.wood ? 0 : 0.2
    m.door.roughness = dr.wood ? 0.73 : 0.45
    swapTex(m.door, dr.wood ?? null)
    this.applyInterior(f.interior)
    if (upgrades.flooring) {
      swapTex(m.floorWood, 'oak_floor')
      this.resetFloorGrain()
      m.floorWood.color.set(upgrades.flooring === 'honey' ? '#dec098' : '#806454')
    }
    if (this.kitchenMaterials) {
      const palette = interiorPalette(f.interior)
      const kitchen = upgrades.kitchen === 'natural' ? INTERIOR_PALETTES['light-oak'] : palette
      const dark = upgrades.kitchen === 'dark'
      const { cabinet, counter, tile } = this.kitchenMaterials
      finishCabinet(cabinet, dark ? 'walnut_veneer' : kitchen.cabinet, !!palette.floorAlbedo)
      cabinet.color.set(dark ? '#ffffff' : upgrades.kitchen === 'natural' ? '#cba476' : kitchen.cabinetTint)
      finishCounter(counter, dark ? 'concrete' : kitchen.counter, !!palette.floorAlbedo, 0.45)
      counter.color.set(dark ? '#57534e' : kitchen.counterTint)
      const style = LA_REBUILD_STYLES.some(({ id }) => id === f.interior) || !!recipePalette(f.interior)
      finishStone(tile, style && !dark ? kitchen.tile : 'glazed_tile', style && !dark, 0.38, 0.68)
      tile.color.set(dark ? '#68625b' : kitchen.tileTint)
    }
  }

  private interiorFixtures?: Record<'rattan' | 'paper' | 'plaster' | 'cane', THREE.MeshStandardMaterial>

  private prepareInteriorFixtures(): void {
    if (this.interiorFixtures) return
    const rattan = pbr('jute', { color: '#c8a46f', envMapIntensity: 0.32, tile: 0.21, roughness: 0.94, normalScale: 0.92 })
    const caneWeave = canvasTex(128, 128, (ctx) => {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, 128, 128)
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 6
      // Repeat four pairs of strands and stitch the diagonal strands across the tile boundary.
      for (let i = -128; i <= 256; i += 32) {
        ctx.beginPath()
        ctx.moveTo(i, 0); ctx.lineTo(i, 128)
        ctx.moveTo(0, i); ctx.lineTo(128, i)
        ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128)
        ctx.moveTo(i + 128, 0); ctx.lineTo(i, 128)
        ctx.stroke()
      }
    })
    caneWeave.colorSpace = THREE.NoColorSpace
    caneWeave.repeat.setScalar(1 / 0.038)
    const cane = rattan.clone()
    cane.color.set('#cbaa75')
    cane.alphaMap = caneWeave
    cane.alphaTest = 0.34
    const paper = canvasTex(256, 256, (ctx) => {
      ctx.fillStyle = '#f9efdb'
      ctx.fillRect(0, 0, 256, 256)
      ctx.fillStyle = '#d7c8ae'
      for (let y = 0; y < 256; y += 16) ctx.fillRect(0, y, 256, 2)
      const random = rng(1934)
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = i % 2 ? '#ede1cd' : '#fff6e7'
        ctx.fillRect(random() * 256, random() * 256, 1 + random() * 8, 0.5)
      }
    })
    paper.repeat.setScalar(1 / 0.32)
    const shade = solid('#fff5e2', 0.93, 0, { map: paper, emissiveMap: paper,
      emissive: new THREE.Color('#ffddb0'), emissiveIntensity: 0.12, side: THREE.DoubleSide })
    const plaster = pbr('plaster', { tile: 0.75, roughness: 0.96, normalScale: 0.42, aoIntensity: 0.14 })
    rattan.name = 'rattan'
    cane.name = 'cane'
    shade.name = 'paper'
    plaster.name = 'ceramic'
    this.interiorFixtures = { rattan, paper: shade, plaster, cane }
  }

  setPaperLight(level: number, listing = false): void {
    if (this.interiorFixtures) this.interiorFixtures.paper.emissiveIntensity = 0.12 + level * (listing ? 2.5 : 0.52)
  }

  private resetFloorGrain(): void {
    this.floorGrain.value = 1
    this.floorAlbedo.value.setRGB(1, 1, 1)
    this.floorSource.value.copy(this.floorAlbedo.value)
    this.m.floorWood.roughness = 0.57
    this.m.floorWood.normalScale.setScalar(0.35)
  }

  applyInterior(key: string): void {
    const p = interiorPalette(key)
    const m = this.m
    const floor = p.floorAlbedo
    const style = LA_REBUILD_STYLES.some(({ id }) => id === key)
    const coordinated = style || !!recipePalette(key)
    if (style !== this.listingFloor) {
      this.listingFloor = style
      m.floorWood.needsUpdate = true
      for (const material of [m.wallInt, m.ceiling]) setListingFinish(material, style ? listingPlaster : undefined)
      const millwork = [m.wood, m.woodDark, m.cabinet, m.counter]
      if (this.kitchenMaterials) {
        millwork.push(this.kitchenMaterials.cabinet)
        setListingFinish(this.kitchenMaterials.counter, style ? listingKitchenCounter : undefined)
      }
      for (const material of millwork) setListingFinish(material, style ? listingMillwork : undefined)
    }
    if (coordinated) this.prepareInteriorFixtures()
    swapTex(m.floorWood, p.floor, 0, floor?.tile)
    this.resetFloorGrain()
    m.floorWood.color.set(p.floorTint ?? '#ffffff')
    if (floor) {
      const source = new THREE.Color(ALBEDO_AVERAGES[p.floor] ?? '#9b8163')
      this.floorAlbedo.value.set(floor.color)
      this.floorSource.value.copy(source)
      this.floorGrain.value = floor.grain
      m.floorWood.roughness = floor.roughness
      m.floorWood.normalScale.setScalar(0.9)
      if (p.floor === 'oak_floor') {
        m.floorWood.normalMap = assetTexture('tex/oak_floor_detail/normal.webp', false, floor.tile)
        m.floorWood.roughnessMap = assetTexture('tex/oak_floor_detail/arm.webp', false, floor.tile)
      }
      // Preserve the same finish in renderers that use only the material's texture and multiplier.
      m.floorWood.color.copy(albedoMultiplier(floor.color, source))
      this.floorSource.value.multiply(m.floorWood.color)
    }
    m.wallInt.color.set(p.wall)
    m.wallInt.normalScale.setScalar(style ? 0.44 : p.surface?.plasterNormal ?? 0.25)
    m.ceiling.color.set(p.ceiling)
    m.ceiling.normalScale.setScalar(style ? 0.24 : 0.15)
    m.baseboard.color.set(p.trim ?? p.wall).multiplyScalar(p.trim ? 1 : 0.98)
    finishCabinet(m.cabinet, p.cabinet, coordinated)
    m.cabinet.color.set(p.cabinetTint)
    m.counter.color.set(p.counterTint)
    finishCounter(m.counter, p.counter, coordinated, 0.51)
    finishStone(m.tile, p.tile, coordinated, 1, 1)
    m.tile.color.set(p.tileTint)
    finishStone(m.floorTile, coordinated ? p.tile : 'travertine', coordinated, 0.55, 0.75)
    m.floorTile.color.set(coordinated ? p.tileTint : '#ffffff')
    this.backsplash?.color.set(p.tileTint)
    capTextileAlbedo(m.fabric.color.set(p.fabric))
    swapTex(m.fabric, style ? key === 'california-modern' || key === 'coastal' ? 'linen' : 'wool_weave' : 'fabric_weave',
      0, style ? (key === 'california-modern' || key === 'coastal' ? 0.24 : 0.36) : 0.36)
    m.fabric.normalScale.setScalar(style ? 0.66 : 0.55)
    const sofa = m.sofaFabric as THREE.MeshPhysicalMaterial
    capTextileAlbedo(sofa.color.set(p.fabric))
    sofa.sheenColor.copy(sofa.color)
    swapTex(sofa, style ? 'linen' : 'fabric_weave', 0, style ? 0.24 : 1 / 7)
    sofa.normalScale.setScalar(style ? 0.65 : 0.48)
    sofa.sheen = style ? 0.20 : Math.min(p.surface?.upholsterySheen ?? 0.22, 0.24)
    swapTex(m.fabricAccent, style ? 'wool_weave' : 'fabric_weave', 0, 0.32)
    m.fabricAccent.normalScale.setScalar(style ? 0.63 : 0.6)
    m.fabricAccent.color.set(key === 'warm-minimal-organic' ? '#b9a18a' : p.fabricAccent)
    m.brass.color.set(p.metal)
    const jute = key === 'japandi'
    if (jute) m.rug.color.copy(albedoMultiplier(p.rug, new THREE.Color(ALBEDO_AVERAGES.jute)))
    else capTextileAlbedo(m.rug.color.set(p.rug))
    m.rug.map = jute ? texSet('jute', 0.7).map : this.wovenRug
    m.rug.normalScale.setScalar(key === 'warm-minimal-organic' ? 1.0 : 0.66)
    capTextileAlbedo(m.linen.color.set(p.linen ?? '#f6f3ee'))
    const linen = texSet('linen', style ? 0.23 : 0.35, 0, style ? 'linen' : 'fabric_weave')
    for (const material of [m.linen, m.lampShade]) {
      material.map = linen.map
      material.normalMap = linen.normalMap
      material.aoMap = material.roughnessMap = linen.arm
    }
    m.lampShade.emissiveMap = linen.map
    m.lampShade.normalScale.setScalar(style ? 0.37 : 0.25)
    m.linen.normalScale.setScalar(style ? 0.43 : 0.32)
    swapTex(m.mattress, style ? 'cotton_percale' : 'fabric_weave', 0, style ? 0.11 : 0.30)
    m.mattress.normalScale.setScalar(style ? 0.23 : 0.45)
    capTextileAlbedo(m.mattress.color.set(p.linen ?? '#f6f4ef').lerp(new THREE.Color('#ffffff'), p.linen ? 0.12 : 0))
    m.ceramic.color.set(p.ceramic ?? '#e8e2d6')
    m.lampShade.color.set(p.lampShade ?? '#f1e9dc')
    swapTex(m.wood, p.wood?.tex ?? 'white_oak_veneer', 0, 0.85)
    m.wood.normalScale.setScalar(style ? 0.72 : p.surface ? 0.56 : 0.45)
    m.wood.roughness = p.surface?.woodRoughness ?? 0.66
    if (p.wood?.albedo) m.wood.color.copy(albedoMultiplier(p.wood.albedo, new THREE.Color(ALBEDO_AVERAGES[p.wood.tex])))
    else m.wood.color.set(p.wood?.tint ?? '#ffffff')
    m.woodDark.color.set(key === 'mid-century-modern' ? '#b68468' : key === 'japandi' ? '#514c46' : '#ffffff')
    m.woodDark.normalScale.setScalar(style ? 0.72 : 0.5)
    m.leather.color.copy(p.leather ? albedoMultiplier(p.leather, new THREE.Color(ALBEDO_AVERAGES[style ? 'saddle_leather' : 'leather'])) : new THREE.Color(LEATHER_TINT))
    const leather = texSet(style ? 'saddle_leather' : 'leather', style ? 0.30 : 0.38)
    m.leather.map = leather.map
    m.leather.normalMap = leather.normalMap
    m.leather.roughnessMap = m.leather.aoMap = leather.arm
    m.leather.normalScale.setScalar(style ? 0.61 : 0.45)
    m.leather.roughness = style ? 1 : p.surface ? 0.50 : 0.58
    if (p.surface) {
      const finish = this.recipeLeather ??= new THREE.MeshPhysicalMaterial()
      copyPhysicalFinish(m.leather, finish)
      finish.clearcoat = p.surface.leatherClearcoat
      finish.clearcoatRoughness = 0.38
      finish.clearcoatNormalMap = leather.normalMap
      finish.clearcoatNormalScale.setScalar(0.18)
    }
    if (style) {
      const finish = this.listingTextiles ??= {
        fabric: new THREE.MeshPhysicalMaterial(),
        fabricAccent: new THREE.MeshPhysicalMaterial(),
        leather: new THREE.MeshPhysicalMaterial(),
      }
      for (const name of ['fabric', 'fabricAccent', 'leather'] as const) copyPhysicalFinish(m[name], finish[name])
      finish.fabric.sheen = 0.19
      finish.fabric.sheenRoughness = 0.75
      finish.fabric.sheenColor.copy(m.fabric.color)
      finish.fabricAccent.sheen = key === 'mid-century-modern' ? 0.58 : 0.28
      finish.fabricAccent.sheenRoughness = 0.63
      finish.fabricAccent.sheenColor.copy(m.fabricAccent.color).lerp(new THREE.Color('#eee2cb'), 0.29)
      finish.leather.clearcoat = 0.23
      finish.leather.clearcoatRoughness = 0.48
      finish.leather.clearcoatNormalMap = leather.normalMap
      finish.leather.clearcoatNormalScale.setScalar(0.24)
    }
    swapTex(m.stair, p.cabinet)
    m.stair.color.set(p.cabinetTint)
  }
}

const ALBEDO_AVERAGES: Partial<Record<TexKey, string>> = {
  light_oak_floor: '#9b8163', oak_floor: '#a27654', leather: '#633829', saddle_leather: '#673e29', white_oak_veneer: '#907a63', jute: '#bcb194',
}

function albedoMultiplier(target: string, source: THREE.Color): THREE.Color {
  const color = new THREE.Color(target)
  return color.setRGB(color.r / source.r, color.g / source.g, color.b / source.b)
}

/** Keep the scale of veins independent from the scale of pores and polishing marks. */
function finishStone(mat: THREE.MeshStandardMaterial, key: TexKey, styled: boolean, normal: number, roughness: number): void {
  swapTex(mat, key)
  const original = texSet(key)
  const honed = key === 'travertine' || key === 'travertine_warm'
  const pack = styled && honed ? 'honed_stone_detail' : styled && key === 'marble' ? 'polished_stone_detail' : null
  const tile = honed ? 0.54 : 0.78
  mat.normalMap = pack ? assetTexture(`tex/${pack}/normal.webp`, false, tile) : original.normalMap
  mat.roughnessMap = pack ? assetTexture(`tex/${pack}/arm.webp`, false, tile) : original.arm
  mat.normalScale.setScalar(pack ? (honed ? 0.75 : 0.35) : normal)
  mat.roughness = pack ? 1 : roughness
}

function finishCounter(mat: THREE.MeshStandardMaterial, key: TexKey, styled: boolean, fallback: number): void {
  const concrete = styled && key === 'concrete'
  finishStone(mat, key, styled, concrete ? 0.72 : 0.55, concrete ? 0.94 : fallback)
}

function finishCabinet(mat: THREE.MeshStandardMaterial, key: TexKey | null, styled = false): void {
  swapTex(mat, key, key === 'walnut_veneer' || (styled && key === 'ash_veneer') ? Math.PI / 2 : 0, styled ? 0.86 : undefined)
  if (!key) {
    const grain = texSet('white_oak_veneer')
    mat.normalMap = grain.normalMap
    mat.roughnessMap = grain.arm
  }
  mat.normalScale.setScalar(key ? 1 : 0.14)
  mat.roughness = key ? 1 : 0.82
}

function swapTex(mat: THREE.MeshStandardMaterial, key: TexKey | null, rotation = 0, tile?: number): void {
  if (mat.userData.tex === key && mat.userData.rotation === rotation && mat.userData.tile === tile) return
  const ts = key ? texSet(key, tile, rotation) : null
  mat.map = ts?.map ?? null
  mat.normalMap = ts?.normalMap ?? null
  mat.aoMap = ts?.arm ?? null
  mat.roughnessMap = ts?.arm ?? null
  Object.assign(mat.userData, { tex: key, rotation, tile })
  mat.needsUpdate = true
}
