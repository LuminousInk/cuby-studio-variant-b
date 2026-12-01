import * as THREE from 'three'
import type { BuiltHome } from '../builder/buildHome'
import { GeoBuilder } from '../builder/geo'
import type { WallFrame } from '../builder/walls'
import type { LevelSpec } from '../model/spec'
import type { MaterialLibrary } from './materials'

export type WallView = 'up' | 'cutaway' | 'down'

/** Positive when the wall is between the eye and a room behind it. */
export function cutawayFacing(frame: WallFrame, rooms: BuiltHome['rooms'], eye: THREE.Vector3): number {
  const x = (frame.a[0] + frame.b[0]) / 2
  const z = (frame.a[1] + frame.b[1]) / 2
  const dx = eye.x - x, dz = eye.z - z
  const distance = Math.hypot(dx, dz)
  if (distance < 0.001) return 0
  const facing = (normal: [number, number]) => (dx * normal[0] + dz * normal[1]) / distance
  if (frame.nOut) return facing(frame.nOut)

  const side = facing(frame.nl)
  if (Math.abs(side) < 0.25) return 0
  // A partition only cuts when a room sits behind that span, rather than when
  // the camera is looking down its length or out from the end of the house.
  for (const { center: [cx, cz] } of rooms) {
    const along = (cx - x) * frame.dir[0] + (cz - z) * frame.dir[1]
    const across = (cx - x) * frame.nl[0] + (cz - z) * frame.nl[1]
    if (Math.abs(along) <= frame.len / 2 + 0.8 && across * Math.sign(side) < -0.25) return Math.abs(side)
  }
  return 0
}

type WallMesh = THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>
const UNCUT = 1e5

function clipWallMaterial<T extends THREE.Material>(variant: T, source: T, heights: THREE.DataTexture, count: number): T {
  variant.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile.call(variant, shader, renderer)
    shader.uniforms.wallCutHeights = new THREE.Uniform(heights)
    shader.vertexShader = `attribute float wallOwner;
uniform sampler2D wallCutHeights;
varying float cutWallDistance;
${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  cutWallDistance = position.y - texture2D(wallCutHeights, vec2((wallOwner + 0.5) / ${count}.0, 0.5)).r;`)}`
    shader.fragmentShader = `varying float cutWallDistance;
${shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (cutWallDistance > 0.0) discard;`)}`
  }
  variant.customProgramCacheKey = () => source.customProgramCacheKey() + '|wall-cut:' + count
  return variant
}

/** Indexed views keep each original material batch together, even when individual walls are cut. */
class WallBatch {
  readonly mesh: WallMesh
  private index: THREE.BufferAttribute | null = null
  private sourceGeometry: THREE.BufferGeometry | null = null

  constructor(private readonly source: WallMesh, group: THREE.Group, private readonly variant?: (material: THREE.Material) => THREE.Material,
    depth?: THREE.MeshDepthMaterial) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), source.material)
    this.mesh.name = source.name
    this.mesh.castShadow = source.castShadow
    this.mesh.receiveShadow = source.receiveShadow
    this.mesh.renderOrder = source.renderOrder
    this.mesh.customDepthMaterial = depth
    group.add(this.mesh)
  }

  update(hidden: (id: number) => boolean): void {
    const { geometry, material } = this.source
    const attribute = geometry.getAttribute('wallOwner')
    const source = geometry.index!
    const dst = this.mesh.geometry
    if (this.sourceGeometry !== geometry) {
      this.sourceGeometry = geometry
      for (const [name, array] of Object.entries(geometry.attributes)) dst.setAttribute(name, array)
      dst.boundingBox = geometry.boundingBox
      dst.boundingSphere = geometry.boundingSphere
      const array = source.array instanceof Uint32Array ? new Uint32Array(source.count) : new Uint16Array(source.count)
      this.index = new THREE.BufferAttribute(array, 1).setUsage(THREE.DynamicDrawUsage)
      dst.setIndex(this.index)
    }
    this.mesh.material = this.variant ? Array.isArray(material) ? material.map(this.variant) : this.variant(material) : material
    dst.clearGroups()
    let count = 0
    const target = this.index!.array
    const groups = Array.isArray(material) ? geometry.groups : [{ start: 0, count: source.count, materialIndex: 0 }]
    for (const group of groups) {
      const start = count
      for (let i = group.start; i < group.start + group.count; i += 3) {
        if (hidden(attribute.getX(source.getX(i)))) continue
        target[count++] = source.getX(i)
        target[count++] = source.getX(i + 1)
        target[count++] = source.getX(i + 2)
      }
      if (count > start && Array.isArray(material)) dst.addGroup(start, count - start, group.materialIndex)
    }
    dst.setDrawRange(0, count)
    this.index!.needsUpdate = true
    this.mesh.visible = count > 0
  }
}

function kneeWall(builder: GeoBuilder, frame: WallFrame, elevation: number, height: number, capOnly = false): void {
  if (height < 0.01) return
  const gap = (frame.wall.openings ?? []).filter((opening) => opening.sill < height - 0.02 && opening.head > height)
    .sort((a, b) => a.at - a.width / 2 - (b.at - b.width / 2))
  const base = frame.exterior ? Math.min(frame.bottom, elevation) : elevation
  const pos = (side: WallFrame['left'], t: number): [number, number] => [
    THREE.MathUtils.lerp(side[0][0], side[1][0], t), THREE.MathUtils.lerp(side[0][1], side[1][1], t),
  ]
  const segment = (from: number, to: number, top: number) => {
    if (to - from < 0.001 || top <= 0) return
    const a = from / frame.len, b = to / frame.len
    builder.prism('wall', [pos(frame.left, a), pos(frame.left, b), pos(frame.right, b), pos(frame.right, a)],
      base, elevation + top, { top: true, sides: !capOnly })
  }
  let cursor = 0
  for (const opening of gap) {
    const from = Math.max(cursor, opening.at - opening.width / 2)
    const to = Math.min(frame.len, opening.at + opening.width / 2)
    segment(cursor, from, height)
    if (!capOnly) segment(from, to, opening.sill)
    cursor = Math.max(cursor, to)
  }
  segment(cursor, frame.len, height)
}

export class Cutaway {
  readonly group = new THREE.Group()
  private batches: WallBatch[] = []
  private knee: WallBatch | null = null
  private kneeSource: WallMesh | null = null
  private level = ''
  private mode: WallView = 'up'
  private lowered: boolean[] = []
  private readonly moving = new Map<number, { from: number; to: number; elapsed: number }>()
  private heights: THREE.DataTexture | null = null
  private depthSource: THREE.MeshDepthMaterial | null = null
  private depth: THREE.MeshDepthMaterial | null = null
  private variants = new Map<THREE.Material, THREE.Material>()
  private temporaryCap: THREE.Mesh | null = null
  private elevation = 0
  private dirty = true
  private eye = new THREE.Vector3(Infinity, Infinity, Infinity)
  private activeRooms: BuiltHome['rooms'] = []

  constructor(private readonly home: BuiltHome, private readonly lib: MaterialLibrary) {
    this.group.name = 'wall cutaway'
    this.group.visible = false
  }

  invalidate(): void {
    this.dirty = true
    for (const [source, variant] of this.variants) variant.copy(source)
  }

  setLevel(level: LevelSpec | undefined): void {
    this.group.visible = !!level
    if (!level || level.id === this.level) return
    this.disposeGeometry()
    this.level = level.id
    this.elevation = level.elevation
    this.activeRooms = this.home.rooms.filter((room) => room.level === level.id)
    this.lowered = [false]
    const frames = this.home.wallFrames.get(level.id) ?? []
    const count = 1 + frames.length
    const heights = this.heights = new THREE.DataTexture(new Float32Array(count).fill(UNCUT), count, 1, THREE.RedFormat, THREE.FloatType)
    heights.needsUpdate = true
    this.depthSource = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
    this.depth = clipWallMaterial(this.depthSource.clone(), this.depthSource, heights, count)
    const variant = (source: THREE.Material) => {
      let material = this.variants.get(source)
      if (!material) {
        material = clipWallMaterial(source.clone(), source, heights, count)
        this.variants.set(source, material)
      }
      return material
    }
    const source = this.home.walls.children.filter((mesh): mesh is WallMesh =>
      mesh instanceof THREE.Mesh && mesh.userData.planLevel === level.id && !!mesh.geometry.getAttribute('wallOwner'))
    this.batches = source.map((mesh) => new WallBatch(mesh, this.group, variant, this.depth!))

    const builder = new GeoBuilder()
    frames.forEach((frame, i) => {
      const from = builder.buckets.get('wall')?.vcount ?? 0
      kneeWall(builder, frame, level.elevation, this.kneeHeight(frame))
      builder.markWall(i + 1, new Map([['wall', from]]))
    })
    this.kneeSource = builder.build({ wall: this.lib.m.wallInt }, { name: 'capped knee walls' }).children[0] as WallMesh | undefined ?? null
    this.knee = this.kneeSource && new WallBatch(this.kneeSource, this.group)
    this.dirty = true
  }

  private kneeHeight(frame: WallFrame): number {
    return Math.min(0.9, frame.topAt(0) - this.elevation, frame.topAt(frame.len) - this.elevation)
  }

  update(mode: WallView, eye: THREE.Vector3, dt: number, animate: boolean): boolean {
    if (!this.group.visible) return false
    const changedMode = mode !== this.mode
    const needFacing = this.dirty || changedMode || mode === 'cutaway' && this.eye.distanceToSquared(eye) >= 0.025 ** 2
    if (!needFacing && !this.moving.size) return false
    this.mode = mode
    this.eye.copy(eye)
    let changed = this.dirty || changedMode
    let silhouetteChanged = false
    const frames = this.home.wallFrames.get(this.level) ?? []
    const heights = this.heights
    if (!heights) return false
    const values = heights.image.data as Float32Array
    if (needFacing) for (const [i, frame] of frames.entries()) {
      const id = i + 1
      const before = this.lowered[id] ?? false
      const lower = mode === 'down' || cutawayFacing(frame, this.activeRooms, eye) > (before ? 0.13 : 0.25)
      this.lowered[id] = lower
      if (lower === before) continue
      changed = true
      silhouetteChanged = true
      const knee = this.elevation + this.kneeHeight(frame)
      const top = Math.max(...[0, frame.len, ...frame.kinks].map(frame.topAt)) + 0.65
      if (animate && top - knee > 0.1) {
        const from = this.moving.has(id) ? values[id] : lower ? top : knee
        values[id] = from
        this.moving.set(id, { from, to: lower ? knee : top, elapsed: 0 })
      }
    }
    const animated = this.moving.size > 0
    if (animated) {
      const caps = new GeoBuilder()
      for (const [id, transition] of this.moving) {
        transition.elapsed += dt
        const t = Math.min(1, transition.elapsed / 0.27)
        if (t === 1) {
          this.moving.delete(id)
          values[id] = UNCUT
          changed = true
          continue
        }
        values[id] = THREE.MathUtils.lerp(transition.from, transition.to, THREE.MathUtils.smoothstep(t, 0, 1))
        const frame = frames[id - 1]
        if (values[id] <= Math.min(frame.topAt(0), frame.topAt(frame.len))) {
          kneeWall(caps, frame, this.elevation, values[id] - this.elevation, true)
        }
      }
      heights.needsUpdate = true
      this.temporaryCap?.removeFromParent()
      this.temporaryCap?.geometry.dispose()
      this.temporaryCap = caps.build({ wall: this.lib.m.wallInt }, { name: 'moving wall caps' }).children[0] as THREE.Mesh | undefined ?? null
      if (this.temporaryCap) this.group.add(this.temporaryCap)
    }
    if (!changed) return animated
    const hidden = (i: number) => !!this.lowered[i] && !this.moving.has(i)
    for (const batch of this.batches) batch.update(hidden)
    this.knee?.update((id) => !hidden(id))
    this.dirty = false
    return silhouetteChanged || animated
  }

  private disposeGeometry(): void {
    for (const object of this.group.children) (object as WallMesh).geometry.dispose()
    this.group.clear()
    this.kneeSource?.geometry.dispose()
    this.moving.clear()
    this.temporaryCap = null
    this.heights?.dispose()
    this.depth?.dispose()
    this.depthSource?.dispose()
    for (const mat of this.variants.values()) mat.dispose()
    this.variants.clear()
  }

  dispose(): void {
    this.group.removeFromParent()
    this.disposeGeometry()
  }
}
