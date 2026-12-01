import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from '../../live/node_modules/three/build/three.module.js'
import { visibleGeometry } from './free-vantage.mjs'

test('packed rugs occlude floor rays at their world position', () => {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2))
  floor.position.set(12, 0.5, -4)
  floor.userData.matKey = 'floorWood'

  const packedPositions = new THREE.Int16BufferAttribute([
    -32767, 0, -32767, -32767, 0, 32767, 32767, 0, 32767,
    -32767, 0, -32767, 32767, 0, 32767, 32767, 0, -32767,
  ], 3, true)
  const rug = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', packedPositions))
  rug.position.set(12, 0.51, -4)

  const scene = new THREE.Group().add(floor, rug)
  const geometry = visibleGeometry([scene], new Set([floor]))
  const line = new THREE.Ray(new THREE.Vector3(12.2, 2.1, -3.8), new THREE.Vector3(0, -1, 0))
  const ground = geometry.floor.raycastFirst(line)
  assert.ok(ground)
  const cover = geometry.body.raycastFirst(line, THREE.DoubleSide, 0, ground.distance)
  assert.ok(cover)
  assert.ok(Math.abs(cover.point.y - 0.51) < 1e-6)
  assert.ok(rug.geometry.attributes.position.normalized)
})
