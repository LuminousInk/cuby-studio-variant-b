import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import type { RoomInfo } from '../builder/buildHome'
import { RoomProbes } from './probes'

it('publishes a sliced probe only when all six faces belong to the current capture', () => {
  const scene = new THREE.Scene()
  const hidden = new THREE.Group()
  const fallback = new THREE.Texture()
  const material = new THREE.MeshStandardMaterial({ envMap: fallback })
  const outer = new THREE.WebGLRenderTarget(8, 8)
  const target = new THREE.WebGLRenderTarget(8, 8)
  const refreshed = new THREE.WebGLRenderTarget(8, 8)
  using filter = vi.spyOn(THREE.PMREMGenerator.prototype, 'fromCubemap')
    .mockReturnValueOnce(target).mockReturnValueOnce(refreshed)
  let renderTarget: THREE.WebGLRenderTarget | null = outer
  let face = 2
  let mip = 1
  const faces: [number, number][] = []
  const renderer = {
    coordinateSystem: THREE.WebGLCoordinateSystem,
    shadowMap: { autoUpdate: true, needsUpdate: true },
    xr: { enabled: true },
    toneMapping: THREE.ACESFilmicToneMapping,
    getRenderTarget: () => renderTarget,
    getActiveCubeFace: () => face,
    getActiveMipmapLevel: () => mip,
    setRenderTarget: (next: THREE.WebGLRenderTarget, nextFace = 0, nextMip = 0) => {
      renderTarget = next
      face = nextFace
      mip = nextMip
    },
    render: (_scene: THREE.Scene, camera: THREE.Camera) => {
      expect(hidden.visible).toBe(false)
      expect(renderer.shadowMap.needsUpdate).toBe(false)
      expect(material.envMap).toBe(fallback)
      faces.push([camera.matrixWorld.elements[12], face])
    },
  }
  const probes = new RoomProbes(renderer as unknown as THREE.WebGLRenderer, 32, true)
  const room = (name: string, x: number): RoomInfo => ({
    id: name, name, center: [x, 0], level: 'main', floorY: 0, kind: 'bed', poly: [], area: 1,
  })
  const rooms = [room('left', -4), room('right', 4)]
  const step = () => probes.step(scene, [hidden], 1, true)

  try {
    probes.setMaterials([material])
    probes.invalidate(rooms)
    probes.current = RoomProbes.key(rooms[0])
    expect(step()).toBe(false)
    probes.current = RoomProbes.key(rooms[1])
    for (let i = 0; i < 6; i++) {
      expect(step()).toBe(false)
      expect(probes.currentPending).toBe(true)
    }
    expect(faces).toEqual([[-4, 0], [4, 0], [4, 1], [4, 2], [4, 3], [4, 4], [4, 5]])
    expect(filter).not.toHaveBeenCalled()
    expect(step()).toBe(true)
    expect(material.envMap).toBe(target.texture)
    expect(probes.currentPending).toBe(false)

    probes.invalidate(rooms)
    expect(step()).toBe(false)
    expect(material.envMap).toBe(target.texture)
    probes.invalidate(rooms)
    expect(probes.step(scene, [hidden], 1, true, true)).toBe(true)
    expect(faces.slice(-7).map(([, index]) => index)).toEqual([0, 0, 1, 2, 3, 4, 5])
    expect(probes.currentPending).toBe(false)
    expect(material.envMap).toBe(refreshed.texture)
    expect([renderTarget, face, mip]).toEqual([outer, 2, 1])
    expect(renderer.shadowMap.needsUpdate).toBe(true)
    expect(renderer.xr.enabled).toBe(true)
    expect(hidden.visible).toBe(true)
  } finally {
    probes.dispose()
    outer.dispose()
    fallback.dispose()
    material.dispose()
  }
})
