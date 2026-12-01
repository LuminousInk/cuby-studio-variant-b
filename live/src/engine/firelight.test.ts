import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { Firelight } from './firelight'
import type { Hearth } from '../furniture/hearths'

function hearth(x = 0): Hearth {
  return { origin: new THREE.Vector3(x, 0.45, 0), heading: 0, width: 1.1, height: 0.3, depth: 0.12, open: false }
}

function eye(z = 4): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 30)
  camera.position.set(0, 1.6, z)
  camera.lookAt(0, 0.7, 0)
  camera.updateMatrixWorld()
  return camera
}

describe('firelight visibility', () => {
  it('uses a single light for multiple visible hearths and stops with the tab hidden', () => {
    const fire = new Firelight()
    fire.setHearths([hearth(), hearth(0.8)], [])
    const camera = eye()
    fire.update(camera, 0.033, 1, true, true)
    expect(fire.group.children.filter((child) => child instanceof THREE.Mesh && child.visible)).toHaveLength(2)
    const lights = fire.group.children.filter((child) => child instanceof THREE.PointLight)
    expect(lights).toHaveLength(1)
    expect(lights[0].position.x).toBe(0)
    const daylight = lights[0].intensity
    fire.update(camera, 0.033, 0, true, true)
    expect(lights[0].intensity).toBeGreaterThan(daylight)
    fire.update(camera, 0.033, 0, false, true)
    expect(fire.active).toBe(false)
    expect(lights[0].visible).toBe(false)
    fire.update(camera, 0.033, 0, true, true)
    expect(fire.active).toBe(true)
    fire.dispose()
  })

  it('does not render behind an opaque wall or behind a recessed firebox', () => {
    const fire = new Firelight()
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial())
    wall.position.z = 1.5
    wall.updateMatrixWorld()
    fire.setHearths([hearth()], [wall])
    fire.update(eye(), 0, 0, true, false)
    expect(fire.active).toBe(false)
    fire.setHearths([hearth()], [])
    fire.update(eye(-4), 0, 0, true, false)
    expect(fire.active).toBe(false)
    fire.dispose()
    wall.geometry.dispose()
    wall.material.dispose()
  })
})
