import * as THREE from 'three'
import type { Finishes, FrameColor } from '../model/spec'

// ---------------------------------------------------------------------------------------------
// Texture sets live in public/assets/tex/<key>/{color,normal,arm}.webp (arm = AO, roughness, metal)
// Builder geometry carries UVs in METRES, so every texture gets repeat = 1 / tileSize(m).
// ---------------------------------------------------------------------------------------------

export type TexKey =
  | 'cedar' | 'oak_floor' | 'light_oak_floor' | 'walnut_veneer' | 'white_oak_veneer' | 'ash_veneer' | 'deck'
  | 'pebbles' | 'river_pebbles' | 'forest_ground' | 'mud_leaves' | 'stone_path' | 'concrete' | 'plaster'
  | 'travertine' | 'travertine_warm' | 'marble' | 'fabric_weave' | 'linen' | 'jute' | 'grass' | 'leather'
  | 'desert_ground' | 'sandy_gravel' | 'gravel_light' | 'bark'

/** real-world size (m) covered by one texture tile */
export const TEX_TILE: Record<TexKey, number> = {
  cedar: 2.4, oak_floor: 2.0, light_oak_floor: 2.0, walnut_veneer: 1.2, white_oak_veneer: 1.2, ash_veneer: 1.2,
  deck: 2.0, pebbles: 1.2, river_pebbles: 1.2, forest_ground: 2.0, mud_leaves: 2.0, stone_path: 2.5,
  concrete: 2.0, plaster: 2.0, travertine: 1.6, travertine_warm: 1.6, marble: 1.4, fabric_weave: 0.5, linen: 0.6,
  jute: 0.8, grass: 2.5, leather: 0.6, desert_ground: 3, sandy_gravel: 1.5, gravel_light: 1.5, bark: 1.0,
}

export interface TexSet { map: THREE.Texture; normalMap: THREE.Texture | null; arm: THREE.Texture }

let assetBase = './assets/'
export function setAssetBase(base: string): void { assetBase = base }
export function assetUrl(rel: string): string { return assetBase + rel }

const loader = new THREE.TextureLoader()
const texCache = new Map<string, THREE.Texture>()
let maxAniso = 8
let loading = 0

export function setMaxAnisotropy(n: number): void { maxAniso = n }

/** Pending texture loads, so the app can show progress / wait before screenshots. */
export function texturesPending(): number { return loading }

/** One Texture per (file, repeat, rotation): no clones, so uploads always happen after the image arrives. */
function tex(url: string, srgb: boolean, rep: number, rot: number): THREE.Texture {
  const key = `${url}|${srgb ? 's' : 'l'}|${rep.toFixed(4)}|${rot.toFixed(3)}`
  let t = texCache.get(key)
  if (!t) {
    loading++
    t = loader.load(url, () => { loading-- }, undefined, () => { loading-- })
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = maxAniso
    t.repeat.set(rep, rep)
    t.rotation = rot
    texCache.set(key, t)
  }
  return t
}

/** A standalone texture that participates in the same load and shadow-refresh tracking as PBR sets. */
export function assetTexture(path: string, srgb = true, tile = 1): THREE.Texture {
  return tex(assetUrl(path), srgb, 1 / tile, 0)
}

export function texSet(key: TexKey, tile = TEX_TILE[key], rotate = 0, colorKey = key): TexSet {
  const rep = 1 / tile
  const u = (f: string) => assetUrl(`tex/${key}/${f}.webp`)
  return { map: tex(assetUrl(`tex/${colorKey}/color.webp`), true, rep, rotate), normalMap: tex(u('normal'), false, rep, rotate), arm: tex(u('arm'), false, rep, rotate) }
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
  const ts = texSet(key, o.tile, o.rotate, o.colorTexture)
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

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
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

/** subtle large-scale variation for painted metal / roofing (roughness in G, used as roughnessMap) */
function metalRoughTex(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
    const r = rng(7)
    g.fillStyle = 'rgb(255,150,0)'
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2400; i++) {
      const v = 120 + Math.floor(r() * 70)
      g.fillStyle = `rgba(255,${v},0,0.10)`
      const x = r() * 256, y = r() * 256
      g.fillRect(x, y, 1 + r() * 3, 8 + r() * 60)
    }
  }, false)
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
}
export const METAL_FINISHES: Record<string, { label: string; color: string; metal: number; rough: number }> = {
  'charcoal': { label: 'Charcoal', color: '#2a2c2e', metal: 0.55, rough: 0.48 },
  'graphite': { label: 'Graphite', color: '#3c4044', metal: 0.55, rough: 0.45 },
  'bronze': { label: 'Dark Bronze', color: '#3b3129', metal: 0.6, rough: 0.45 },
  'galvalume': { label: 'Galvalume', color: '#a7abad', metal: 0.85, rough: 0.38 },
  'sage': { label: 'Sage', color: '#5c6b5c', metal: 0.45, rough: 0.5 },
  'white': { label: 'Bone White', color: '#e6e2d8', metal: 0.35, rough: 0.5 },
}
export const STUCCO_FINISHES: Record<string, { label: string; color: string }> = {
  'chalk': { label: 'Chalk', color: '#ebe7dd' },
  'sand': { label: 'Sand', color: '#d8c7aa' },
  'greige': { label: 'Greige', color: '#bdb6aa' },
  'fog': { label: 'Fog', color: '#c9ccc8' },
}
export const TRIM_FINISHES: Record<string, { label: string; color: string }> = {
  'black': { label: 'Black', color: '#141516' },
  'bronze': { label: 'Bronze', color: '#3a2f27' },
  'white': { label: 'White', color: '#ecebe6' },
}
export const DOOR_FINISHES: Record<string, { label: string; color: string; wood?: boolean }> = {
  'black': { label: 'Black', color: '#1a1b1c' },
  'oak': { label: 'Oak', color: '#ffffff', wood: true },
  'rust': { label: 'Rust', color: '#7a3b22' },
  'sage': { label: 'Sage', color: '#55634f' },
}

export interface InteriorPalette {
  label: string
  floor: TexKey
  floorTint: string
  wall: string
  ceiling: string
  cabinet: TexKey
  cabinetTint: string
  counter: TexKey
  counterTint: string
  tile: TexKey
  tileTint: string
  fabric: string
  fabricAccent: string
  metal: string
  rug: string
}
export const INTERIOR_PALETTES: Record<string, InteriorPalette> = {
  'light-oak': {
    label: 'Light Oak & Limestone', floor: 'light_oak_floor', floorTint: '#ffffff', wall: '#efebe3', ceiling: '#f4f2ed',
    cabinet: 'white_oak_veneer', cabinetTint: '#f2e6d6', counter: 'marble', counterTint: '#ffffff', tile: 'travertine', tileTint: '#ffffff',
    fabric: '#e9e3d8', fabricAccent: '#7d8a6a', metal: '#b08d57', rug: '#d8ccb6',
  },
  'walnut': {
    label: 'Walnut & Travertine', floor: 'oak_floor', floorTint: '#b9906c', wall: '#ede5d9', ceiling: '#f1ece4',
    cabinet: 'walnut_veneer', cabinetTint: '#ffffff', counter: 'travertine_warm', counterTint: '#ffffff', tile: 'travertine_warm', tileTint: '#ffffff',
    fabric: '#ddd2c2', fabricAccent: '#8c5a3c', metal: '#9b7b4c', rug: '#c7b398',
  },
  'ash': {
    label: 'Ash & Slate', floor: 'light_oak_floor', floorTint: '#bdb7ad', wall: '#e3e2de', ceiling: '#eeeeeb',
    cabinet: 'ash_veneer', cabinetTint: '#d9d6d0', counter: 'concrete', counterTint: '#6f7174', tile: 'concrete', tileTint: '#5f6164',
    fabric: '#c9c7c2', fabricAccent: '#3f4a4f', metal: '#2c2c2c', rug: '#9e9a93',
  },
}

export const FRAME_COLORS: Record<FrameColor, string> = { black: '#121314', bronze: '#3a2f27', white: '#ecebe6', wood: '#8a6a4a' }

// ---------------------------------------------------------------------------------------------
// The library: one shared instance of every architectural material, mutated when finishes change.
// ---------------------------------------------------------------------------------------------

export type ArchMat =
  | 'siding' | 'metal' | 'metalSeam' | 'stucco' | 'stone' | 'panel' | 'concrete' | 'foundation'
  | 'roof' | 'roofSeam' | 'fascia' | 'soffit' | 'trim' | 'frame' | 'glass' | 'door' | 'garage' | 'post'
  | 'deck' | 'pavers' | 'gutter' | 'solar' | 'solarFrame' | 'railing'
  | 'wallInt' | 'ceiling' | 'floorWood' | 'floorTile' | 'floorStone' | 'floorCarpet' | 'baseboard' | 'stair'
  | 'cabinet' | 'counter' | 'tile' | 'fabric' | 'fabricAccent' | 'brass' | 'rug' | 'linen' | 'chrome' | 'blackMetal'
  | 'porcelain' | 'mirror' | 'glow' | 'lampShade' | 'mattress' | 'wood' | 'woodDark' | 'leaf' | 'soil' | 'ceramic'
  | 'leather' | 'stainless'

/** materials that live indoors: they get much less sky light (no real GI in raster mode) */
export const INTERIOR_MATS: ArchMat[] = ['wallInt', 'ceiling', 'floorWood', 'floorTile', 'floorStone', 'floorCarpet', 'baseboard', 'stair',
  'cabinet', 'counter', 'tile', 'fabric', 'fabricAccent', 'linen', 'rug', 'mattress', 'wood', 'woodDark', 'leather', 'porcelain', 'ceramic', 'lampShade']

/** Use the already-rendered opaque color for a soft view through large walk-mode windows. */
class WindowBackdrop {
  camera: THREE.Camera | null = null
  readonly color = new THREE.Uniform(new THREE.FramebufferTexture(1, 1))
  readonly texel = new THREE.Uniform(new THREE.Vector2())
  readonly enabled = new THREE.Uniform(false)
  private frame = -1

  update(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    const target = renderer.getRenderTarget()
    this.enabled.value = camera === this.camera && target !== null && target.samples === 0
    if (!this.enabled.value || !target || renderer.info.render.frame === this.frame) return
    const { width, height } = target
    const type = target.texture.type
    const texture = this.color.value
    if (texture.image.width !== width || texture.image.height !== height || texture.type !== type) {
      texture.dispose()
      texture.image = { width, height }
      texture.type = type
      texture.minFilter = texture.magFilter = THREE.LinearFilter
      texture.needsUpdate = true
      this.texel.value.set(1 / width, 1 / height)
    }
    renderer.copyFramebufferToTexture(texture)
    this.frame = renderer.info.render.frame
  }
}

export class MaterialLibrary {
  readonly m = {} as Record<ArchMat, THREE.MeshStandardMaterial>
  finishes: Finishes | null = null
  readonly physicalGlass: THREE.MeshPhysicalMaterial
  private readonly windowBackdrop: WindowBackdrop | null

  setWindowCamera(camera: THREE.Camera | null): void {
    if (this.windowBackdrop) this.windowBackdrop.camera = camera
  }

  disposeWindowBackdrop(): void {
    this.windowBackdrop?.color.value.dispose()
  }

  constructor(realtimeGlass = false, softenWindows = false) {
    this.windowBackdrop = softenWindows ? new WindowBackdrop() : null
    const m = this.m
    m.siding = pbr('cedar', { rotate: 0, tile: 2.0, normalScale: 1.1, aoIntensity: 1 })
    m.metal = solid('#2a2c2e', 0.48, 0.55, { roughnessMap: metalRoughTex() })
    m.metalSeam = solid('#2a2c2e', 0.62, 0.35)
    m.stucco = pbr('plaster', { color: '#ebe7dd', normalScale: 0.6, tile: 2.5 })
    m.stone = pbr('travertine', { tile: 1.8 })
    m.panel = pbr('plaster', { color: '#c4c0b8', normalScale: 0.35, tile: 3 })
    m.concrete = pbr('concrete', { color: '#bdbab3', tile: 2.5 })
    m.foundation = pbr('concrete', { color: '#8f8d88', tile: 2.5 })
    m.roof = solid('#2a2c2e', 0.5, 0.6, { roughnessMap: metalRoughTex() })
    m.roofSeam = solid('#2a2c2e', 0.42, 0.65)
    m.fascia = solid('#1d1e20', 0.55, 0.5)
    m.soffit = pbr('cedar', { rotate: Math.PI / 2, color: '#ffffff', normalScale: 0.8 })
    m.trim = solid('#141516', 0.5, 0.4)
    m.frame = solid('#121314', 0.38, 0.55)
    const glass = new THREE.MeshPhysicalMaterial({
      color: '#eef3f2', roughness: 0.015, metalness: 0, transmission: 1, thickness: 0.012, ior: 1.52,
      envMapIntensity: 1.25, side: THREE.DoubleSide, specularIntensity: 1, attenuationColor: new THREE.Color('#cfe0dc'), attenuationDistance: 0.6,
    })
    this.physicalGlass = realtimeGlass ? glass.clone() : glass
    if (realtimeGlass) {
      // For thin architectural panes, composite the foreground reflection directly over
      // the opaque scene. This avoids three.js' second render of every opaque object.
      glass.transmission = 0
      glass.transparent = true
      glass.depthWrite = false
      glass.forceSinglePass = true
      glass.premultipliedAlpha = true
      const backdrop = this.windowBackdrop
      if (backdrop) glass.onBeforeRender = (renderer, _scene, camera) => backdrop.update(renderer, camera)
      glass.onBeforeCompile = (shader) => {
        if (backdrop) {
          shader.uniforms.uWindowColor = backdrop.color
          shader.uniforms.uWindowTexel = backdrop.texel
          shader.uniforms.uWindowBackdrop = backdrop.enabled
          shader.fragmentShader = `
            uniform sampler2D uWindowColor;
            uniform vec2 uWindowTexel;
            uniform bool uWindowBackdrop;
          ` + shader.fragmentShader
        }
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <opaque_fragment>', `
            float grazing = pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
            outgoingLight += totalSpecular * 0.12 - totalDiffuse * 0.98;
            diffuseColor.a = 0.04 + 0.68 * grazing;
            ${backdrop ? `
              if (uWindowBackdrop) {
                vec2 uv = gl_FragCoord.xy * uWindowTexel;
                vec2 d = uWindowTexel * 1.3;
                vec3 throughGlass = (
                  texture2D(uWindowColor, uv + d).rgb +
                  texture2D(uWindowColor, uv - d).rgb +
                  texture2D(uWindowColor, uv + vec2(d.x, -d.y)).rgb +
                  texture2D(uWindowColor, uv + vec2(-d.x, d.y)).rgb
                ) * 0.25;
                outgoingLight += throughGlass * (1.0 - diffuseColor.a);
                diffuseColor.a = 1.0;
              }
            ` : ''}
            #include <opaque_fragment>`)
          .replace('#include <premultiplied_alpha_fragment>', '')
      }
      glass.customProgramCacheKey = () => backdrop ? 'soft-thin-window' : 'thin-window'
    }
    m.glass = glass
    m.door = solid('#1a1b1c', 0.45, 0.2)
    m.garage = solid('#2a2c2e', 0.45, 0.5)
    m.post = solid('#1a1b1d', 0.5, 0.5)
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
    m.railing = solid('#1b1c1e', 0.5, 0.5)
    // interior
    m.wallInt = pbr('plaster', { color: '#efebe3', normalScale: 0.25, tile: 3, aoIntensity: 0.4 })
    m.ceiling = pbr('plaster', { color: '#f4f2ed', normalScale: 0.15, tile: 3, aoIntensity: 0.3 })
    m.floorWood = pbr('light_oak_floor', { tile: 2.0, roughness: 0.57, normalScale: 0.35, aoIntensity: 0.4 })
    m.floorTile = pbr('travertine', { tile: 1.6, roughness: 0.75, normalScale: 0.55 })
    m.floorStone = pbr('travertine_warm', { tile: 1.6, roughness: 0.7, normalScale: 0.55 })
    m.floorCarpet = pbr('jute', { tile: 0.8 })
    m.baseboard = solid('#eeeae2', 0.6)
    m.stair = pbr('white_oak_veneer', { tile: 1.2 })
    m.cabinet = pbr('white_oak_veneer', { tile: 1.2, color: '#f2e6d6' })
    m.counter = pbr('marble', { tile: 1.4, roughness: 0.51, normalScale: 0.55 })
    m.tile = pbr('travertine', { tile: 1.2 })
    m.fabric = pbr('fabric_weave', { color: '#e9e3d8', tile: 0.36, roughness: 1, normalScale: 0.55, aoIntensity: 0.28 })
    m.fabricAccent = pbr('fabric_weave', { color: '#7d8a6a', tile: 0.32, roughness: 1, normalScale: 0.6, aoIntensity: 0.3 })
    // Pair neutral woven albedo with the linen's finer physical surface maps.
    m.linen = pbr('linen', { colorTexture: 'fabric_weave', color: '#f6f3ee', tile: 0.35, roughness: 1, normalScale: 0.32, aoIntensity: 0.22 })
    m.rug = pbr('jute', { color: '#d8ccb6', tile: 0.62, normalScale: 0.66, aoIntensity: 0.55 })
    const brushedRoughness = metalRoughTex()
    m.brass = solid('#b08d57', 0.4, 1, { roughnessMap: brushedRoughness })
    m.chrome = solid('#d8dadc', 0.12, 1)
    m.blackMetal = solid('#151515', 0.45, 0.7)
    m.porcelain = solid('#f4f3ef', 0.18, 0, { envMapIntensity: 1.2 })
    m.mirror = solid('#ffffff', 0.02, 1)
    m.glow = solid('#000000', 1, 0, { emissive: new THREE.Color('#ffd9a8'), emissiveIntensity: 2.5 })
    m.lampShade = pbr('linen', { colorTexture: 'fabric_weave', color: '#f1e9dc', tile: 0.35, normalScale: 0.25, aoIntensity: 0.2, side: THREE.DoubleSide })
    m.lampShade.emissive.set('#ffcf94')
    m.lampShade.emissiveIntensity = 0
    m.mattress = pbr('fabric_weave', { color: '#f6f4ef', tile: 0.3, normalScale: 0.45, aoIntensity: 0.25 })
    m.wood = pbr('white_oak_veneer', { tile: 0.85, roughness: 0.66, normalScale: 0.45 })
    m.woodDark = pbr('walnut_veneer', { tile: 0.85, roughness: 0.7, normalScale: 0.5 })
    m.leaf = solid('#4f6b3a', 0.7, 0, { side: THREE.DoubleSide })
    m.soil = pbr('mud_leaves', { tile: 1.5, color: '#7a6a5a' })
    m.ceramic = solid('#e8e2d6', 0.55, 0)
    m.leather = pbr('leather', { color: '#ae7854', tile: 0.38, roughness: 0.58, normalScale: 0.45, aoIntensity: 0.18 })
    m.stainless = solid('#c9ccce', 0.52, 1, { roughnessMap: brushedRoughness })
    for (const [k, mat] of Object.entries(m)) mat.name = k
    for (const k of INTERIOR_MATS) m[k].envMapIntensity = 0.32
  }

  /** the material set handed to furniture generators */
  furn(): import('../furniture/kit').FurnMats {
    const m = this.m
    return {
      fabric: m.fabric, fabricAccent: m.fabricAccent, linen: m.linen, mattress: m.mattress, leather: m.leather,
      wood: m.wood, woodDark: m.woodDark, cabinet: m.cabinet, counter: m.counter, tile: m.tile, brass: m.brass,
      chrome: m.chrome, blackMetal: m.blackMetal, porcelain: m.porcelain, glass: m.glass, mirror: m.mirror,
      ceramic: m.ceramic, rug: m.rug, glow: m.glow, lampShade: m.lampShade, leaf: m.leaf, soil: m.soil, stainless: m.stainless,
    }
  }

  applyFinishes(f: Finishes): void {
    this.finishes = f
    const m = this.m
    const sd = SIDING_FINISHES[f.siding] ?? SIDING_FINISHES['natural-cedar']
    m.siding.color.set(sd.tint)
    m.soffit.color.set(sd.tint)
    const mt = METAL_FINISHES[f.metal] ?? METAL_FINISHES.charcoal
    for (const k of ['metal', 'metalSeam', 'garage'] as const) {
      m[k].color.set(mt.color); m[k].metalness = k === 'metalSeam' ? mt.metal * 0.6 : mt.metal; m[k].roughness = k === 'metalSeam' ? Math.min(0.75, mt.rough * 1.3) : mt.rough
    }
    m.metalSeam.color.multiplyScalar(1.12)
    const rf = METAL_FINISHES[f.roof] ?? METAL_FINISHES.charcoal
    for (const k of ['roof', 'roofSeam'] as const) { m[k].color.set(rf.color); m[k].metalness = rf.metal; m[k].roughness = rf.rough }
    m.fascia.color.set(rf.color).multiplyScalar(0.8)
    m.gutter.color.set(rf.color).multiplyScalar(0.85)
    const st = STUCCO_FINISHES[f.stucco] ?? STUCCO_FINISHES.chalk
    m.stucco.color.set(st.color)
    const tr = TRIM_FINISHES[f.trim] ?? TRIM_FINISHES.black
    m.trim.color.set(tr.color)
    m.post.color.set(tr.color)
    m.railing.color.set(tr.color)
    m.frame.color.set(FRAME_COLORS[f.frames] ?? FRAME_COLORS.black)
    const dr = DOOR_FINISHES[f.door] ?? DOOR_FINISHES.black
    m.door.color.set(dr.color)
    this.applyInterior(f.interior)
  }

  applyInterior(key: string): void {
    const p = INTERIOR_PALETTES[key] ?? INTERIOR_PALETTES['light-oak']
    const m = this.m
    swapTex(m.floorWood, p.floor)
    m.floorWood.color.set(p.floorTint)
    m.wallInt.color.set(p.wall)
    m.ceiling.color.set(p.ceiling)
    m.baseboard.color.set(p.wall).multiplyScalar(0.98)
    swapTex(m.cabinet, p.cabinet)
    m.cabinet.color.set(p.cabinetTint)
    swapTex(m.counter, p.counter)
    m.counter.color.set(p.counterTint)
    swapTex(m.tile, p.tile)
    m.tile.color.set(p.tileTint)
    m.fabric.color.set(p.fabric)
    m.fabricAccent.color.set(p.fabricAccent)
    m.brass.color.set(p.metal)
    m.rug.color.set(p.rug)
    swapTex(m.stair, p.cabinet)
    m.stair.color.set(p.cabinetTint)
  }
}

function swapTex(mat: THREE.MeshStandardMaterial, key: TexKey): void {
  if ((mat.userData.tex as string | undefined) === key) return
  const ts = texSet(key, TEX_TILE[key])
  mat.map = ts.map
  mat.normalMap = ts.normalMap
  mat.aoMap = ts.arm
  mat.roughnessMap = ts.arm
  mat.userData.tex = key
  mat.needsUpdate = true
}
