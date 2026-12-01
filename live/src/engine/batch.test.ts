import '../test/domStub'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { FIXTURE_HOMES } from '../test/fixtures'
import { MaterialLibrary } from '../engine/materials'
import { buildHome } from '../builder/buildHome'
import { wallFrames } from '../builder/walls'
import { placeFurniture } from '../furniture/catalog'
import { stats } from '../test/golden'
import { batchByCluster, batchGeometryOnLevel, batchInstanceOnLevel, setBatchLevel, StaticBatchCuller, WallOcclusion } from './batch'
import { isInstanceBatch } from './instances'
import { furnitureLod } from './models'
import type { LevelSpec } from '../model/spec'

describe('furniture batching', () => {
  it('keeps per-material triangles and bounds while cutting draw calls', async () => {
    const spec = FIXTURE_HOMES[0]
    const ground = () => 0
    const lib = new MaterialLibrary()
    const home = buildHome(spec, lib, ground)

    // glTF models cannot be fetched under node: they are skipped in both runs, so the comparison holds
    const plain = stats(await placeFurniture(spec, lib, home, ground, { batch: false }))
    const batched = stats(await placeFurniture(spec, lib, home, ground))

    expect(Object.keys(batched.byMat)).toEqual(Object.keys(plain.byMat))
    for (const key of Object.keys(plain.byMat)) {
      expect(batched.byMat[key]!.tris, `triangles for material ${key}`).toBe(plain.byMat[key]!.tris)
    }

    expect(batched.bounds.length).toBe(plain.bounds.length)
    for (let i = 0; i < plain.bounds.length; i++) {
      expect(batched.bounds[i]!, `bounds[${i}]`).toBeCloseTo(plain.bounds[i]!, 2)
    }

    expect(batched.meshes).toBeLessThanOrEqual(Math.floor(plain.meshes * 0.4))
  })

  it('shows only the selected floor in shared mesh and instance batches', () => {
    const renderer = {
      getContext: () => ({ createBuffer: () => ({}), bindBuffer() {}, bufferData() {} }),
    } as unknown as THREE.WebGLRenderer
    const root = new THREE.Group()
    const material = new THREE.MeshBasicMaterial()
    const shared = new THREE.BoxGeometry()
    const add = (geometry: THREE.BufferGeometry, level: string) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.userData.planLevel = level
      root.add(mesh)
    }
    add(new THREE.PlaneGeometry(), 'ground')
    add(shared, 'ground')
    add(new THREE.PlaneGeometry(), 'upper')
    add(shared, 'upper')

    const batched = batchByCluster(root, () => 'inside', { renderer })
    expect(batched.children).toHaveLength(2)
    const instances = batched.children.find(isInstanceBatch)!
    const mesh = batched.children.find((object) => !isInstanceBatch(object)) as THREE.Mesh

    expect(setBatchLevel(mesh, 'ground')).toBe(true)
    expect(mesh.geometry.drawRange).toEqual({ start: 0, count: 6 })
    expect(setBatchLevel(mesh, 'upper')).toBe(true)
    expect(mesh.geometry.drawRange).toEqual({ start: 6, count: 6 })
    expect(batchGeometryOnLevel(mesh, 'upper').index?.array).toEqual(mesh.geometry.index?.array.slice(6))
    expect(setBatchLevel(mesh, 'other')).toBe(false)
    expect(setBatchLevel(mesh)).toBe(true)
    expect(mesh.geometry.drawRange).toEqual({ start: 0, count: Infinity })

    expect(setBatchLevel(instances, 'upper')).toBe(true)
    expect(instances.getVisibilityAt(0)).toBeFalsy()
    expect(instances.getVisibilityAt(1)).toBeTruthy()
    expect(batchInstanceOnLevel(instances, 0, 'ground')).toBe(true)
    expect(batchInstanceOnLevel(instances, 1, 'ground')).toBe(false)
    expect(setBatchLevel(instances, 'other')).toBe(false)
    expect(setBatchLevel(instances)).toBe(true)
    expect(instances.getVisibilityAt(0)).toBeTruthy()
    expect(instances.getVisibilityAt(1)).toBeTruthy()
  })

  it('keeps phone LODs for repeated palette-mapped scans while merging the other shared finishes', () => {
    const renderer = {
      getContext: () => ({ createBuffer: () => ({}), bindBuffer() {}, bufferData() {} }),
    } as unknown as THREE.WebGLRenderer
    const root = new THREE.Group()
    const material = new THREE.MeshStandardMaterial()
    const scan = new THREE.PlaneGeometry()
    const other = new THREE.PlaneGeometry()
    furnitureLod.set(scan, { error: 0.01, index: btoa(String.fromCharCode(0, 0, 1, 0, 2, 0)) })
    for (const geometry of [scan, scan, other, other]) {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.userData.sharedFinish = true
      root.add(mesh)
    }

    const phone = batchByCluster(root, () => 'inside', { renderer, mergeSharedFinishes: true, phoneLod: true })
    expect(phone.children).toHaveLength(2)
    const instances = phone.children.find(isInstanceBatch)!
    expect(instances.instancesCount).toBe(2)
    expect(instances.LODinfo.render.levels[1].object.geometry.index?.count).toBe(3)
    const merged = phone.children.find((object) => !isInstanceBatch(object)) as THREE.Mesh
    expect(merged.material).toBe(material)
    expect(merged.geometry.index?.count).toBe(12)

    const fullDetail = batchByCluster(root, () => 'inside', { renderer, mergeSharedFinishes: true })
    expect(fullDetail.children).toHaveLength(1)
    expect((fullDetail.children[0] as THREE.Mesh).geometry.index?.count).toBe(24)
  })

  it('trims offscreen furniture parts for the live camera and restores the full batch', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
    const furniture = new THREE.Group()
    const material = new THREE.MeshStandardMaterial()
    for (const x of [-10, 0, 10]) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), material)
      mesh.position.set(x, 0, -3)
      furniture.add(mesh)
    }
    const batch = batchByCluster(furniture, () => 'inside', { keepPartBounds: true })
    const mesh = batch.children[0] as THREE.Mesh
    const culler = new StaticBatchCuller()

    culler.cull(camera, batch)
    expect(mesh.visible).toBe(true)
    expect(mesh.geometry.drawRange).toEqual({ start: 6, count: 6 })
    culler.restore()
    expect(mesh.geometry.drawRange).toEqual({ start: 0, count: Infinity })

    camera.position.x = 5
    culler.cull(camera, batch)
    expect(mesh.visible).toBe(false)
    culler.restore()
    expect(mesh.visible).toBe(true)

    camera.position.x = 10
    culler.cull(camera, batch)
    expect(mesh.geometry.drawRange).toEqual({ start: 12, count: 6 })
    culler.restore()
    expect(mesh.geometry.index!.count).toBe(18)
  })

  it('only culls bounds fully behind a solid wall segment and keeps the window opening clear', () => {
    const walls = new WallOcclusion()
    walls.update([{
      id: 'main', name: 'Main', elevation: 0, ceiling: 2.7, rooms: [],
      corners: { left: [-3, -2], right: [3, -2] },
      walls: [{ id: 'wall', a: 'left', b: 'right', openings: [{ id: 'window', kind: 'window', at: 3, width: 1, sill: 0.8, head: 2.2 }] }],
    }], new THREE.Vector3(0, 1.5, 0))
    const bounds = (x: number, z: number) => new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 1, z), new THREE.Vector3(0.2, 0.5, 0.2))
    expect(walls.occludes(bounds(2, -3))).toBe(true)
    expect(walls.occludes(bounds(0, -3))).toBe(false)
    expect(walls.occludes(bounds(1, -1))).toBe(false)
  })

  it('culls beneath a sill while keeping the sightline through its opening', () => {
    const level: LevelSpec = {
      id: 'main', name: 'Main', elevation: 0, ceiling: 2.7, rooms: [],
      corners: { left: [-3, -2], right: [3, -2] },
      walls: [{
        id: 'wall', a: 'left', b: 'right',
        openings: [{ id: 'window', kind: 'window', at: 3, width: 1, sill: 0.8, head: 2.2 }],
      }],
    }
    const walls = new WallOcclusion()
    walls.updateFrames(new Map([[level.id, wallFrames(level, [])]]), new THREE.Vector3(0, 1.5, 0))
    const size = new THREE.Vector3(0.1, 0.1, 0.1)
    expect(walls.occludes(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(0, 0.2, -3), size))).toBe(true)
    expect(walls.occludes(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(0, 1.5, -3), size))).toBe(false)
  })

  it('culls the lower storey only where a built floor blocks the sightline', () => {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2))
    floor.userData.matKey = 'floorWood'
    const walls = new WallOcclusion()
    const frames = new Map()
    walls.updateFrames(frames, new THREE.Vector3(0, 1, 0), floor)
    const lower = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(-2, -1, 1), new THREE.Vector3(0.1, 0.1, 0.1))
    expect(walls.occludes(lower)).toBe(true)
    expect(walls.occludes(lower.clone().translate(new THREE.Vector3(-10, 0, 0)))).toBe(false)
    walls.updateFrames(frames, new THREE.Vector3(0, -2, 0), floor)
    expect(walls.occludes(lower)).toBe(false)
  })
})
