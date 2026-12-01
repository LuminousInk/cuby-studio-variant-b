import * as THREE from 'three'
import type { WallRange } from '../builder/geo'
import type { BuiltHome } from '../builder/buildHome'
import { authoredRef, exteriorStyle, exteriorZones, wallKey } from '../model/exterior'
import type { ExteriorDesign } from '../model/exterior'
import type { HomeSpec } from '../model/spec'
import type { MaterialLibrary } from './materials'

type IndexArray = Uint16Array | Uint32Array
type WallMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[]>
interface Wall extends WallRange {
  key: string
  value: string
  offset: number
  batch: Batch
}
interface Batch {
  mesh: WallMesh
  original: IndexArray
  walls: Wall[]
}

export class ExteriorWalls {
  private readonly batches = new Map<THREE.Object3D, Batch>()
  private readonly walls = new Map<string, Wall>()
  private readonly hover = this.makeOverlay('#f5f2df', 0.23)
  private readonly pulse = this.makeOverlay('#f5f2df', 0.12)
  private hovered: string | null = null
  private pulseEnd = 0
  private readonly primary: ReturnType<typeof exteriorZones>[0]

  constructor(home: BuiltHome, spec: HomeSpec, private readonly lib: MaterialLibrary) {
    this.primary = exteriorZones(spec)[0]
    home.walls.traverse((object) => {
      const ranges = object.userData.wallRanges as WallRange[] | undefined
      if (!ranges) return
      const mesh = object as WallMesh
      const index = mesh.geometry.index!.array as IndexArray
      const batch: Batch = { mesh, original: index.slice(), walls: [] }
      for (const range of ranges) {
        const key = wallKey(mesh.userData.planLevel, range.id)
        const wall = { ...range, key, value: authoredRef(range.zone), offset: range.start, batch }
        batch.walls.push(wall)
        this.walls.set(key, wall)
      }
      this.batches.set(mesh, batch)
    })
    // These are display overlays. They never participate in navigation or the photo renderer.
    home.root.add(this.hover, this.pulse)
  }

  private makeOverlay(color: string, opacity: number) {
    const material = new THREE.MeshBasicMaterial({
      color, opacity, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    })
    material.name = '__marker'
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
    mesh.visible = false
    mesh.renderOrder = 4
    mesh.raycast = () => {}
    return mesh
  }

  private overlay(mesh: typeof this.hover, walls: Wall[]): void {
    mesh.visible = walls.length > 0
    if (!mesh.visible) return
    const positions: number[] = []
    for (const { batch, start, count } of walls) {
      const position = batch.mesh.geometry.getAttribute('position')
      for (let i = start; i < start + count; i++) {
        const vertex = batch.original[i]
        positions.push(position.getX(vertex), position.getY(vertex), position.getZ(vertex))
      }
    }
    mesh.geometry.dispose()
    mesh.geometry = new THREE.BufferGeometry()
    mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  }

  pick(hit: THREE.Intersection | null, desired: ExteriorDesign): { key: string; value: string; inherited: string } | null {
    if (hit?.faceIndex == null) return null
    const index = hit.faceIndex * 3
    const wall = this.batches.get(hit.object)?.walls.find(({ offset, count }) => index >= offset && index < offset + count)
    return wall ? { key: wall.key, value: wall.value, inherited: this.inherited(wall, desired) } : null
  }

  highlight(key: string | null): boolean {
    if (this.hovered === key) return false
    this.hovered = key
    const wall = key && this.walls.get(key)
    this.overlay(this.hover, wall ? [wall] : [])
    return true
  }

  get animating(): boolean { return this.pulse.visible }

  step(now: number): boolean {
    if (!this.pulse.visible) return false
    const remaining = Math.max(0, (this.pulseEnd - now) / 180)
    this.pulse.material.opacity = 0.13 * remaining * remaining
    this.pulse.visible = remaining > 0
    return true
  }

  clearFeedback(): void {
    this.highlight(null)
    this.pulse.visible = false
  }

  private inherited(wall: Wall, design: ExteriorDesign): string {
    return design[wall.zone === this.primary ? 'primary' : 'secondary'] ?? authoredRef(wall.zone)
  }

  paintMaterials(target: 'siding' | 'stucco'): THREE.MeshStandardMaterial[] {
    const values = new Set<string>()
    for (const { value } of this.walls.values()) {
      const style = exteriorStyle(value)?.style.id
      const match = target === 'stucco' ? value === 'authored:stucco' || style === 'stucco' || style === 'limewash'
        : /^(authored:(siding|board|batten|metal|panel)|cedar|charred|oak|ipe|batten|shiplap|standing-seam|galvalume)$/.test(style ?? value)
      if (match) values.add(value)
    }
    return [...values].map((value) => this.lib.exterior(value))
  }

  prepare(design: ExteriorDesign): THREE.MeshStandardMaterial[] {
    const references = new Set([...this.walls.values()].map((wall) => design.walls?.[wall.key] ?? this.inherited(wall, design)))
    return [...references].map((reference) => this.lib.exterior(reference))
  }

  apply(design: ExteriorDesign, animate = false): void {
    const changed: Wall[] = []
    for (const batch of this.batches.values()) {
      const groups = new Map<string, Wall[]>()
      let dirty = false
      for (const wall of batch.walls) {
        const value = design.walls?.[wall.key] ?? this.inherited(wall, design)
        if (value !== wall.value) {
          wall.value = value
          changed.push(wall)
          dirty = true
        }
        const group = groups.get(value)
        if (group) group.push(wall)
        else groups.set(value, [wall])
      }
      if (!dirty) continue

      // Keep a single draw per material even if its walls are separated in the authored index buffer.
      const { geometry } = batch.mesh
      const index = geometry.index!
      const target = index.array as IndexArray
      const materials: THREE.MeshStandardMaterial[] = []
      geometry.clearGroups()
      let offset = 0
      for (const [value, walls] of groups) {
        const start = offset
        for (const wall of walls) {
          target.set(batch.original.subarray(wall.start, wall.start + wall.count), offset)
          wall.offset = offset
          offset += wall.count
        }
        geometry.addGroup(start, offset - start, materials.length)
        materials.push(this.lib.exterior(value))
      }
      geometry.disposeBoundsTree?.()
      index.needsUpdate = true
      batch.mesh.material = materials.length === 1 ? materials[0] : materials
    }
    if (animate && changed.length) {
      this.pulseEnd = performance.now() + 180
      this.pulse.material.opacity = 0.13
      this.overlay(this.pulse, changed)
    }
  }

  dispose(): void {
    for (const mesh of [this.hover, this.pulse]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
