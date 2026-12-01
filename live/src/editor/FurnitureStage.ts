import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GeoBuilder, v3 } from '../builder/geo'
import { normalizeLevel } from '../builder/normalize'
import type { Engine } from '../engine/Engine'
import { makeItem, makeObject } from '../furniture/catalog'
import type { ItemBounds } from '../model/lint'
import type { FurnitureItem, HomeSpec, LevelSpec } from '../model/spec'
import type { FurniturePreview, FurnitureTarget } from './furnitureEditing'
import { stageRay } from './furnitureEditing'

export class FloorPicker {
  private readonly material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  private readonly mesh: THREE.Mesh | undefined
  private readonly ray = new THREE.Raycaster()

  constructor(spec: HomeSpec, level: LevelSpec) {
    const normalized = normalizeLevel(level)
    const floors = [
      ...normalized.rooms.filter((room) => room.floorVisible !== false)
        .map((room) => ({ poly: room.poly.map((id) => normalized.corners[id]), y: level.elevation })),
      ...(spec.platforms ?? []).filter((p) => (p.level ?? spec.levels[0].id) === level.id)
        .map((p) => ({ poly: p.poly, y: p.top })),
    ]
    const geometry = new GeoBuilder()
    for (const { poly, y } of floors) {
      geometry.polygon('floor', poly.map(([x, z]) => v3(x, y, z)), { origin: v3(0, y, 0), u: v3(1, 0, 0), v: v3(0, 0, -1) })
    }
    this.mesh = geometry.build({ floor: this.material }).children[0] as THREE.Mesh | undefined
    this.mesh?.geometry.computeBoundsTree()
    this.ray.firstHitOnly = true
  }

  pick(engine: Engine, x: number, y: number): FurnitureTarget | null {
    if (!this.mesh) return null
    this.ray.ray.copy(stageRay(engine, x, y))
    const [hit] = this.ray.intersectObject(this.mesh, false)
    return hit ? { point: [hit.point.x, hit.point.z], floor: hit.point.y } : null
  }

  dispose() {
    this.mesh?.geometry.disposeBoundsTree()
    this.mesh?.geometry.dispose()
    this.material.dispose()
  }
}

const validColor = new THREE.Color('#77ffbb')
const invalidColor = new THREE.Color('#ff7667')
const neutralColor = new THREE.Color('#f0f8ff')

function shape(object: THREE.Object3D): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = []
  object.updateMatrixWorld(true)
  const read = new THREE.Vector3()
  object.traverseVisible((node) => {
    if (!(node instanceof THREE.Mesh)) return
    const position = node.geometry.getAttribute('position')
    if (!position) return
    const materials = Array.isArray(node.material) ? node.material : [node.material]
    const count = node.geometry.index?.count ?? position.count
    const points = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const groups: THREE.BufferGeometry['groups'] = node.geometry.groups
    for (let i = 0; i < count; i++) {
      const index = node.geometry.index?.getX(i) ?? i
      read.fromBufferAttribute(position, index).applyMatrix4(node.matrixWorld).toArray(points, i * 3)
      const material = materials.length === 1 ? materials[0] : materials[groups.find((g) => i >= g.start && i < g.start + g.count)?.materialIndex ?? 0]
      const color = (material as THREE.MeshStandardMaterial | undefined)?.color ?? neutralColor
      color.toArray(colors, i * 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    parts.push(geometry)
  })
  const merged = parts.length ? mergeGeometries(parts) : null
  for (const part of parts) part.dispose()
  return merged
}

function disposeObject(object: THREE.Object3D): void {
  if (object.userData.asset) return
  if (object instanceof THREE.Mesh) object.geometry.dispose()
  for (const child of object.children) disposeObject(child)
}

export class FurnitureStage {
  private readonly overlay = new THREE.Group()
  private readonly previewObject = new THREE.Group()
  private readonly ghostMaterial = new THREE.MeshBasicMaterial({
    name: '__marker', vertexColors: true, color: '#ffffff', opacity: 0.67, transparent: true, depthWrite: false,
  })
  private readonly ghost = new THREE.Mesh(new THREE.BufferGeometry(), this.ghostMaterial)
  private readonly footprintMaterial = new THREE.MeshBasicMaterial({
    name: '__marker', color: validColor, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
  })
  private readonly footprint = new THREE.Mesh(new THREE.BufferGeometry(), this.footprintMaterial)
  private readonly edges = new THREE.LineSegments(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ name: '__marker', color: '#edffff', transparent: true, opacity: 0.9 }))
  private shapeKey = ''
  private footprintKey = ''
  private edgeKey = ''
  private live = true
  private frame = 0
  private finishDrop?: () => void

  constructor(private readonly engine: Engine) {
    this.overlay.name = 'furniture controls'
    this.previewObject.add(this.ghost, this.footprint)
    this.previewObject.visible = this.edges.visible = this.ghost.visible = false
    this.ghost.renderOrder = 3
    this.footprint.renderOrder = 4
    this.edges.renderOrder = 4
    this.overlay.add(this.previewObject, this.edges)
    engine.addFurnitureOverlay(this.overlay)
  }

  private model(item: FurnitureItem, box: ItemBounds): void {
    const { wallSnap: _wallSnap, ...params } = item.p ?? {}
    const key = JSON.stringify([item.type, params, item.imported && item.id])
    if (key === this.shapeKey) return
    this.shapeKey = key
    const attach = (object: THREE.Object3D | null) => {
      if (!object) return
      if (this.live && key === this.shapeKey) {
        const geometry = shape(object)
        if (geometry) {
          this.ghost.geometry.dispose()
          this.ghost.geometry = geometry
          this.ghost.visible = true
          this.engine.refreshFurnitureOverlay()
        }
      }
      disposeObject(object)
    }
    const object = !item.imported && makeItem(item.type, params, this.engine.lib.furn(), this.engine.quality.tier)
    if (object) { attach(object); return }
    const fallback = new THREE.BoxGeometry(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2])
    fallback.translate((box.max[0] + box.min[0]) / 2, (box.max[1] + box.min[1]) / 2, (box.max[2] + box.min[2]) / 2)
    const proxy = new THREE.Mesh(fallback, this.ghostMaterial)
    attach(proxy)
    void makeObject(item, this.engine.lib.furn(), this.engine.quality.tier).then(attach).catch(() => {})
  }

  show(candidate: FurniturePreview | null, base: number, floor: number): void {
    this.previewObject.visible = !!candidate
    this.engine.hideFurniturePreviewContact(candidate?.item.id)
    if (candidate) {
      const { item, box, valid } = candidate
      this.model(item, box)
      this.previewObject.position.set(item.x, base, item.z)
      this.previewObject.rotation.y = THREE.MathUtils.degToRad(item.rot ?? 0)
      this.footprint.visible = true
      this.footprint.position.y = floor - base + 0.021
      this.footprintMaterial.color.copy(valid ? validColor : invalidColor)
      this.ghostMaterial.opacity = 0.67
      this.ghost.position.y = 0
      const key = [box.min[0], box.max[0], box.min[2], box.max[2]].join()
      if (key !== this.footprintKey) {
        const [x, , z] = box.min, [X, , Z] = box.max
        const ring = (minX: number, maxX: number, minZ: number, maxZ: number) =>
          [new THREE.Vector2(minX, minZ), new THREE.Vector2(maxX, minZ), new THREE.Vector2(maxX, maxZ), new THREE.Vector2(minX, maxZ)]
        const shape = new THREE.Shape(ring(x - 0.085, X + 0.085, z - 0.085, Z + 0.085))
        shape.holes.push(new THREE.Path(ring(x, X, z, Z).reverse()))
        this.footprint.geometry.dispose()
        this.footprint.geometry = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2)
        this.footprintKey = key
      }
    }
    this.engine.refreshFurnitureOverlay()
  }

  select(item: FurnitureItem | undefined, box: ItemBounds | undefined, y = 0): void {
    this.edges.visible = !!item && !!box
    if (item && box) {
      const key = [box.min, box.max].join()
      if (key !== this.edgeKey) {
        const geometry = new THREE.BoxGeometry(
          box.max[0] - box.min[0] + 0.045, box.max[1] - box.min[1] + 0.045, box.max[2] - box.min[2] + 0.045,
        ).translate((box.max[0] + box.min[0]) / 2, (box.max[1] + box.min[1]) / 2, (box.max[2] + box.min[2]) / 2)
        this.edges.geometry.dispose()
        this.edges.geometry = new THREE.EdgesGeometry(geometry)
        geometry.dispose()
        this.edgeKey = key
      }
      this.edges.position.set(item.x, y, item.z)
      this.edges.rotation.y = THREE.MathUtils.degToRad(item.rot ?? 0)
    }
    this.engine.refreshFurnitureOverlay()
  }

  drop(reduced: boolean): Promise<void> {
    this.finishDrop?.()
    this.footprint.visible = false
    if (reduced) return Promise.resolve()
    const start = performance.now()
    this.ghost.position.y = 0.22
    return new Promise((resolve) => {
      const finish = () => {
        this.finishDrop = undefined
        cancelAnimationFrame(this.frame)
        resolve()
      }
      this.finishDrop = finish
      const update = (now: number) => {
        const seconds = (now - start) / 1000
        this.ghost.position.y = 0.22 * (1 + 19 * seconds) * Math.exp(-19 * seconds)
        this.ghostMaterial.opacity = Math.min(0.91, 0.65 + 1.4 * seconds)
        this.engine.refreshFurnitureOverlay()
        if (seconds < 0.26) this.frame = requestAnimationFrame(update)
        else { this.ghost.position.y = 0; finish() }
      }
      this.frame = requestAnimationFrame(update)
    })
  }

  dispose(): void {
    this.live = false
    this.finishDrop?.()
    this.engine.hideFurniturePreviewContact()
    this.overlay.removeFromParent()
    for (const node of [this.ghost, this.footprint, this.edges]) {
      node.geometry.dispose()
      node.material.dispose()
    }
    this.engine.refreshFurnitureOverlay()
  }
}
