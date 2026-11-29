import * as THREE from 'three'
import { assetUrl } from './materials'
import { DEFAULT_WALL_FINISH, resolveWallFinish, wallFinish, WALL_SURFACES } from '../model/wallFinish'
import type { PaintableFace, WallPaint } from '../model/wallFinish'
import type { BuiltHome } from '../builder/buildHome'
import type { ShellLightmaps } from './lightmaps'

type WallMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[]>
type MapSet = [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture]
const cell = 512
const millworkHeight = 2.8

export function pickedWall(home: BuiltHome, hit: THREE.Intersection): PaintableFace | undefined {
  const face = hit.face
  const geometry = (hit.object as THREE.Mesh).geometry
  const index = face && geometry?.getAttribute('wallFace')?.getX(face.a)
  return index ? home.wallFaces.get(index) : undefined
}

export class WallFinishes {
  private readonly maps = new Map<string, MapSet>()
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>()
  private readonly swapped = new Map<WallMesh, { geometry: THREE.BufferGeometry; material: WallMesh['material'] }>()
  private atlas: HTMLImageElement | null = null
  private loading: Promise<void> | null = null
  private disposed = false

  constructor(private readonly aniso: number, private readonly projectMirror?: (material: THREE.MeshStandardMaterial) => void) {}

  preload(): Promise<void> {
    if (!this.loading) {
      this.loading = new THREE.ImageLoader().loadAsync(assetUrl('tex/wall-finishes.webp')).then((atlas) => {
        if (this.disposed) return
        this.atlas = atlas
        for (const [key, textures] of this.maps) this.fill(Number(key.split(':')[0]), textures)
      }).catch(() => {
        this.loading = null
        console.warn('Wall finish textures could not load')
      })
    }
    return this.loading
  }

  ready(): Promise<void> | null { return this.loading }

  private fill(surface: number, textures: MapSet): void {
    if (!this.atlas) return
    const x = (surface % 2) * 3 * cell
    const y = Math.floor(surface / 2) * cell
    for (const [channel, texture] of textures.entries()) {
      const canvas = texture.image as HTMLCanvasElement
      canvas.getContext('2d')!.drawImage(this.atlas, x + channel * cell, y, cell, cell, 0, 0, cell, cell)
      texture.needsUpdate = true
    }
  }

  private material(index: number, floorY: number, colorOnly: boolean): THREE.MeshStandardMaterial {
    const finish = wallFinish(index)
    const millwork = finish.surface === 'board'
    const key = colorOnly ? `color:${index}` : millwork ? `${index}:${floorY}` : String(index)
    const cached = this.materials.get(key)
    if (cached) return cached
    if (colorOnly) {
      const material = new THREE.MeshStandardMaterial({ name: `Wall · ${finish.label}`, color: finish.color, roughness: 0.9 })
      this.materials.set(key, material)
      return material
    }
    const surface = WALL_SURFACES.findIndex((value) => value === finish.surface)
    const mapKey = millwork ? `${surface}:${floorY}` : String(surface)
    let textures = this.maps.get(mapKey)
    if (!textures) {
      const fallback = [finish.surface === 'limewash' ? '#d0d0d0' : finish.color, '#8080ff', '#ffbc00']
      textures = fallback.map((color, channel) => {
        const canvas = document.createElement('canvas')
        // Keep the dimensions fixed if WebGL uploads the fallback before the atlas arrives.
        canvas.width = canvas.height = cell
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = color
        ctx.fillRect(0, 0, cell, cell)
        const texture = new THREE.CanvasTexture(canvas)
        texture.colorSpace = channel === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace
        texture.name = `${finish.surface} · ${['albedo', 'normal', 'ARM'][channel]}`
        texture.wrapS = THREE.RepeatWrapping
        texture.wrapT = millwork ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
        texture.repeat.set(1 / finish.tile, 1 / (millwork ? millworkHeight : finish.tile))
        if (millwork) texture.offset.y = -floorY / millworkHeight
        texture.anisotropy = this.aniso
        return texture
      }) as MapSet
      this.maps.set(mapKey, textures)
      this.fill(surface, textures)
    }
    const [map, normalMap, arm] = textures
    const metal = finish.surface === 'copper' || finish.surface === 'brass' || finish.surface === 'mirror'
    const material = new THREE.MeshStandardMaterial({
      name: `Wall · ${finish.label}`,
      color: finish.surface === 'limewash' ? finish.color : 0xffffff,
      map, normalMap, roughnessMap: arm, aoMap: arm, metalnessMap: metal ? arm : null,
      normalScale: new THREE.Vector2(finish.normal, finish.normal),
      aoMapIntensity: 0.72,
      roughness: 1,
      metalness: metal ? 1 : 0,
    })
    if (finish.surface === 'mirror') this.projectMirror?.(material)
    this.materials.set(key, material)
    return material
  }

  /** Keep the receiver's canonical index and UVs available for the async daylight bake. */
  reset(): void {
    for (const [mesh, { geometry, material }] of this.swapped) {
      mesh.geometry.dispose()
      mesh.geometry = geometry
      mesh.material = material
    }
    this.swapped.clear()
  }

  apply(home: BuiltHome, paint: WallPaint, lightmaps: ShellLightmaps | null, elevations: ReadonlyMap<string, number>, colorOnly = false): void {
    this.reset()
    if (!Object.keys(paint.rooms).length && !Object.keys(paint.faces).length) return
    const byFace = new Map([...home.wallFaces].map(([id, face]) => [id, resolveWallFinish(paint, face)]))
    for (const object of home.walls.children) {
      const mesh = object as WallMesh
      const { geometry, material } = mesh
      const faces = geometry.getAttribute('wallFace')
      const index = geometry.index
      if (!faces || !index || Array.isArray(material)) continue
      const triangles = new Map<number, number[]>()
      for (let i = 0; i < index.count; i += 3) {
        const first = index.getX(i)
        const finish = byFace.get(faces.getX(first)) ?? DEFAULT_WALL_FINISH
        let group = triangles.get(finish)
        if (!group) { group = []; triangles.set(finish, group) }
        group.push(first, index.getX(i + 1), index.getX(i + 2))
      }
      if (triangles.size === 1 && triangles.has(DEFAULT_WALL_FINISH)) continue

      const painted = geometry.clone()
      // Finish patterns span collinear wall segments. Retain original UVs for
      // signature plaster and keep the independent daylight UVs on channel 2.
      const uv = painted.getAttribute('uv')
      const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal')
      for (let vertex = 0; vertex < faces.count; vertex++) {
        if (!byFace.get(faces.getX(vertex))) continue
        uv.setX(vertex, position.getX(vertex) * normal.getZ(vertex) - position.getZ(vertex) * normal.getX(vertex))
      }
      const reordered = painted.index!
      const materials: THREE.MeshStandardMaterial[] = []
      const level = mesh.userData.lightmapLevel as string | undefined
      const elevation = elevations.get(mesh.userData.planLevel) ?? 0
      let start = 0
      for (const [finish, vertices] of triangles) {
        const source = finish === DEFAULT_WALL_FINISH ? material : this.material(finish, elevation, colorOnly)
        const target = finish !== DEFAULT_WALL_FINISH && lightmaps && level && material.lightMap
          ? lightmaps.variant(source, level) : source
        target.clippingPlanes = material.clippingPlanes
        reordered.array.set(vertices, start)
        painted.addGroup(start, vertices.length, materials.length)
        start += vertices.length
        materials.push(target)
      }
      this.swapped.set(mesh, { geometry, material })
      mesh.geometry = painted
      mesh.material = materials
    }
  }

  activeMaterials(): THREE.MeshStandardMaterial[] {
    return Array.from(this.swapped.keys()).flatMap(({ material }) => material)
  }

  dispose(): void {
    this.reset()
    this.disposed = true
    for (const maps of this.maps.values()) for (const texture of maps) texture.dispose()
    for (const material of this.materials.values()) material.dispose()
    this.maps.clear()
    this.materials.clear()
    this.atlas = null
  }
}
