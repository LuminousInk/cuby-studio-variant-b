import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import type { BuiltHome } from '../builder/buildHome'
import type { Quality } from '../engine/quality'
import type { HomeSpec, ViewSpec } from '../model/spec'
import { Navigator } from './Navigator'

class Canvas extends EventTarget {
  style = {}
  ownerDocument = new EventTarget()
  clientHeight = 800
  setAttribute() {}
  removeAttribute() {}
  closest() { return null }
  getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800 } }
}

function send(target: EventTarget, type: string, props: object) {
  const event = Object.assign(new Event(type, { cancelable: true }), props)
  target.dispatchEvent(event)
  return event
}

const exterior: ViewSpec = { id: 'outside', name: 'Outside', mode: 'orbit', pos: [0, 6, 20], target: [0, 2, 0], fov: 50 }
const interior: ViewSpec = { id: 'inside', name: 'Inside', mode: 'walk', pos: [0, 1.62, 0], target: [0, 1.62, -1], fov: 64 }
const plan: ViewSpec = { id: 'plan', name: 'Plan', mode: 'plan', pos: [0, 24, 5], target: [0, 0, 0], fov: 40 }

let canvas: Canvas
let keys: EventTarget
let camera: THREE.PerspectiveCamera
let nav: Navigator
let ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
let home: BuiltHome
let spec: HomeSpec

beforeEach(() => {
  keys = new EventTarget()
  vi.stubGlobal('window', keys)
  vi.stubGlobal('Element', Canvas)
  vi.stubGlobal('DOMRect', class {
    left: number
    top: number
    constructor(public x = 0, public y = 0, public width = 0, public height = 0) {
      this.left = x
      this.top = y
    }
  })
  canvas = new Canvas()
  camera = new THREE.PerspectiveCamera(50, 1.5, 0.05, 100)
  nav = new Navigator(camera, canvas as unknown as HTMLElement, () => () => 0, {} as Quality)
  ground = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshBasicMaterial())
  ground.rotation.x = -Math.PI / 2
  ground.updateMatrixWorld()
  const root = new THREE.Group()
  home = {
    root, walls: new THREE.Group(), roofs: new THREE.Group(), walkables: [ground], colliders: [], rooms: [],
    bounds: new THREE.Box3(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, 4, 10)),
  } as unknown as BuiltHome
  spec = { views: [exterior, interior, plan], levels: [{ elevation: 0 }] } as unknown as HomeSpec
  nav.setWorld({ home, terrain: ground, spec })
  nav.jumpTo(exterior, { immediate: true, fit: false })
})

afterEach(() => {
  nav?.dispose()
  ground?.geometry.dispose()
  ground?.material.dispose()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function frames(count = 1) {
  for (let i = 0; i < count; i++) nav.update(1 / 60)
}

function walk() {
  nav.jumpTo(interior, { immediate: true, fit: false })
}

function key(code: string, type = 'keydown', extra = {}) {
  return send(keys, type, { code, ...extra })
}

function pointer(type: string, x: number, y: number, options: { button?: number; shiftKey?: boolean; pointerType?: string; id?: number; dx?: number; dy?: number } = {}) {
  const { button = 0, shiftKey = false, pointerType = 'mouse', id = 1, dx = 0, dy = 0 } = options
  const props = {
    pointerType, pointerId: id, clientX: x, clientY: y, shiftKey, button,
    buttons: type === 'pointerup' ? 0 : button === 2 ? 2 : button === 1 ? 4 : 1,
    movementX: dx, movementY: dy,
  }
  send(canvas, type, props)
  if (type === 'pointermove' || type === 'pointerup') send(canvas.ownerDocument, type, props)
}

function wheel(deltaY: number, ctrlKey = false, clientX = 600, clientY = 400) {
  return send(canvas, 'wheel', { deltaY, ctrlKey, clientX, clientY, deltaMode: 0 })
}

function rayHit(x: number, y: number, z: number, wall = false) {
  vi.spyOn(nav, 'pick').mockReturnValue({
    point: new THREE.Vector3(x, y, z), object: ground, distance: 1,
    face: { a: 0, b: 1, c: 2, materialIndex: 0, normal: new THREE.Vector3(0, wall ? 1 : 0, wall ? 0 : 1) },
  })
}

describe('desktop orbit', () => {
  it('left-drag orbits with 0.76 sensitivity on both axes and damped settling', () => {
    const start = nav.snapshot()
    pointer('pointerdown', 600, 400)
    pointer('pointermove', 680, 420, { dx: 80, dy: 20 })
    const end = nav.snapshot()
    expect(end.orbitEndTarget.distanceTo(start.orbitTarget)).toBeLessThan(0.0001)
    const from = new THREE.Spherical().setFromVector3(start.orbitPosition.sub(start.orbitTarget))
    const to = new THREE.Spherical().setFromVector3(end.orbitEndPosition.sub(end.orbitEndTarget))
    expect(to.theta - from.theta).toBeCloseTo(-2 * Math.PI * 0.76 * 80 / 800)
    expect(to.phi - from.phi).toBeCloseTo(-2 * Math.PI * 0.76 * 20 / 800)
    frames()
    expect(camera.position.distanceTo(start.position)).toBeGreaterThan(0)
    expect(camera.position.distanceTo(nav.snapshot().orbitEndPosition)).toBeGreaterThan(1)
    pointer('pointerup', 680, 420)
    frames(120)
    expect(camera.position.distanceTo(nav.snapshot().orbitEndPosition)).toBeLessThan(0.001)
  })

  it.each([{ button: 2 }, { shiftKey: true }])('pans on right- or Shift-drag (%o)', (options) => {
    const from = nav.snapshot()
    pointer('pointerdown', 600, 400, options)
    pointer('pointermove', 640, 430, { ...options, dx: 40, dy: 30 })
    pointer('pointerup', 640, 430, options)
    const to = nav.snapshot()
    expect(to.orbitEndTarget.distanceTo(from.orbitTarget)).toBeGreaterThan(1)
    expect(to.orbitEndPosition.distanceTo(to.orbitEndTarget)).toBeCloseTo(from.orbitPosition.distanceTo(from.orbitTarget))
  })

  it('dollies on middle drag', () => {
    const start = nav.snapshot()
    pointer('pointerdown', 600, 400, { button: 1 })
    pointer('pointermove', 600, 450, { button: 1, dy: 50 })
    pointer('pointerup', 600, 450, { button: 1 })
    const end = nav.snapshot()
    expect(end.orbitEndTarget).toEqual(start.orbitTarget)
    expect(end.orbitEndPosition.distanceTo(end.orbitEndTarget))
      .not.toBeCloseTo(start.orbitPosition.distanceTo(start.orbitTarget))
  })

  it('uses cursor-centered perspective dolly for wheel and control-wheel pinch', () => {
    const start = nav.snapshot()
    wheel(-120, false, 840, 400)
    frames(120)
    const wheeled = nav.snapshot()
    expect(wheeled.orbitPosition.distanceTo(wheeled.orbitTarget)).toBeLessThan(start.orbitPosition.distanceTo(start.orbitTarget))
    expect(wheeled.orbitTarget.distanceTo(start.orbitTarget)).toBeGreaterThan(0.1)
    const now = performance.now()
    vi.spyOn(performance, 'now').mockReturnValue(now + 200)
    expect(wheel(-24, true, 840, 360).defaultPrevented).toBe(true)
    const pinched = nav.snapshot()
    expect(pinched.orbitEndPosition.distanceTo(pinched.orbitEndTarget))
      .toBeCloseTo(wheeled.orbitPosition.distanceTo(wheeled.orbitTarget) * Math.exp(-24 * 0.012))
    expect(pinched.orbitEndTarget.distanceTo(wheeled.orbitTarget)).toBeGreaterThan(0.1)
    frames(120)
    expect(camera.zoom).toBe(1)
    expect(camera.fov).toBe(50)
  })

  it.each([['KeyA', 'KeyW'], ['ArrowLeft', 'ArrowUp']])('orbits and dollies with %s and %s', (turn, forward) => {
    key(turn)
    frames(30)
    key(turn, 'keyup')
    const turned = nav.snapshot()
    expect(turned.orbitEndPosition.x).toBeGreaterThan(2)
    const before = turned.orbitEndPosition.distanceTo(turned.orbitEndTarget)
    key(forward)
    frames(30)
    key(forward, 'keyup')
    const after = nav.snapshot()
    expect(after.orbitEndPosition.distanceTo(after.orbitEndTarget)).toBeLessThan(before)
  })

  it('interrupts a named orbit transition at the rendered pose on press', () => {
    nav.jumpTo({ ...exterior, pos: [10, 8, 20], fov: 60 }, { fit: false })
    frames(8)
    const atPress = nav.snapshot()
    pointer('pointerdown', 600, 400)
    pointer('pointerup', 600, 400)
    frames(120)
    expect(camera.position.distanceTo(atPress.position)).toBeLessThan(0.0001)
    expect(camera.fov).toBe(atPress.fov)
  })

  it('leaves exterior double-click idle and preserves touch double-tap framing', () => {
    rayHit(2, 0, -4)
    const from = nav.snapshot()
    for (const pointerType of ['mouse', 'touch']) {
      for (let i = 0; i < 2; i++) {
        pointer('pointerdown', 600, 400, { pointerType })
        pointer('pointerup', 600, 400, { pointerType })
      }
      const to = nav.snapshot()
      if (pointerType === 'mouse') expect(to.orbitEndTarget).toEqual(from.orbitEndTarget)
      else expect(to.orbitEndTarget.toArray()).toEqual([2, 0, -4])
    }
  })
})

describe('walk', () => {
  it('coasts only after releasing a desktop drag with A’s sensitivity and damping', () => {
    walk()
    pointer('pointerdown', 600, 400, { button: 2 })
    pointer('pointermove', 640, 420, { button: 2, dx: 40, dy: 20 })
    const radians = THREE.MathUtils.degToRad(64) * 1.15 / 800
    frames(6)
    expect(nav.snapshot().yaw).toBeCloseTo(40 * radians, 6)
    expect(nav.snapshot().pitch).toBeCloseTo(20 * radians, 6)
    pointer('pointerup', 640, 420, { button: 2 })
    expect(nav.moving).toBe(true)
    frames()
    expect(nav.snapshot().yaw).toBeCloseTo(40 * radians * (1 + 21 / 60), 6)
    expect(nav.snapshot().vYaw).toBeCloseTo(40 * radians * 21 * Math.exp(-8 / 60), 6)
  })

  it('moves immediately at 1.5 m/s, runs at 3.2 m/s and stops on release', () => {
    walk()
    key('KeyW'); frames(60)
    expect(nav.position.z).toBeCloseTo(-1.5)
    key('ShiftLeft'); frames(30)
    expect(nav.position.z).toBeCloseTo(-3.1)
    key('KeyW', 'keyup'); key('ShiftLeft', 'keyup')
    frames(60)
    expect(nav.position.z).toBeCloseTo(-3.1)
    key('ShiftRight'); key('ArrowUp'); frames(30)
    expect(nav.position.z).toBeCloseTo(-4.7)
    key('ArrowUp', 'keyup'); key('ShiftRight', 'keyup')
    key('ArrowDown'); frames(60)
    expect(nav.position.z).toBeCloseTo(-3.2)
  })

  it('strafes with A/D, reverses with S, turns with arrows and pitches with Q/E', () => {
    walk()
    key('KeyA'); frames(60); key('KeyA', 'keyup')
    expect(nav.position.x).toBeCloseTo(-1.5)
    key('KeyD'); frames(60); key('KeyD', 'keyup')
    expect(nav.position.x).toBeCloseTo(0)
    key('KeyS'); frames(60); key('KeyS', 'keyup')
    expect(nav.position.z).toBeCloseTo(1.5)
    key('ArrowLeft'); frames(60); key('ArrowLeft', 'keyup')
    expect(nav.snapshot().yaw).toBeCloseTo(1.6)
    key('ArrowRight'); frames(60); key('ArrowRight', 'keyup')
    expect(nav.snapshot().yaw).toBeCloseTo(0)
    expect(key('KeyQ').defaultPrevented).toBe(true)
    expect(nav.moving).toBe(true)
    frames(60); key('KeyQ', 'keyup')
    expect(nav.snapshot().pitch).toBeCloseTo(1)
    key('KeyE'); frames(30); key('KeyE', 'keyup')
    expect(nav.snapshot().pitch).toBeCloseTo(0.5)
  })

  it('steps forward or back on wheel and trackpad pinch', () => {
    walk()
    expect(wheel(-300).defaultPrevented).toBe(true)
    expect(nav.position.z).toBeCloseTo(-0.6)
    expect(wheel(50, true).defaultPrevented).toBe(true)
    expect(nav.position.z).toBeCloseTo(-0.3)
  })

  it('uses the distance-scaled desktop click curve, including a wall stand-off', () => {
    walk()
    rayHit(0, 0, -4, true)
    const tap = (options = {}) => {
      pointer('pointerdown', 600, 400, options)
      pointer('pointerup', 600, 400, options)
    }
    tap({ shiftKey: true })
    expect(nav.snapshot().walkTarget).toBeNull()
    tap()
    expect(nav.snapshot().walkTarget?.point.z).toBeCloseTo(-3.45)
    frames()
    expect(nav.position.z).toBeCloseTo(-3.2 / 60)
    frames(60)
    const atSpeed = nav.position.z
    frames()
    expect(nav.position.z - atSpeed).toBeCloseTo(-(3.45 + atSpeed) * 2.2 / 60)
    frames(25)
    const near = nav.position.z
    frames()
    expect(nav.position.z - near).toBeCloseTo(-0.9 / 60)
    frames(240)
    expect(nav.position.z).toBeCloseTo(-3.45, 1)
    expect(nav.snapshot().walkTarget).toBeNull()
  })

  it('routes a desktop click on the adjacent floor through the authored stair landings', () => {
    spec.levels[0].stairs = [{ id: 'stair', from: [-3, -3], to: [-3, -7], width: 1 }]
    spec.levels.push({ ...spec.levels[0], elevation: 3, stairs: [] })
    walk()
    rayHit(-3, 3, -12)
    pointer('pointerdown', 600, 400)
    pointer('pointerup', 600, 400)
    const route = nav.snapshot().walkTarget
    expect(route?.point.toArray()).toEqual([-3, 0, -2.65])
    expect(route?.waypoints.map((point) => point.toArray())).toEqual([[-3, 3, -7.35], [-3, 3, -12]])
  })

  it('preserves wall clearance even for a large wheel step', () => {
    home.colliders.push({ a: [-4, -0.8], b: [4, -0.8], r: 0.08, y0: 0, y1: 3 })
    walk()
    wheel(-120)
    expect(nav.position.z).toBeCloseTo(-0.48)
    key('KeyW')
    frames(60)
    expect(nav.position.z).toBeCloseTo(-0.48)
  })

  it('keeps touch floor taps, joystick speed, and two-finger pinch motion', () => {
    walk()
    rayHit(0, 0, -4)
    pointer('pointerdown', 600, 400, { pointerType: 'touch' })
    pointer('pointerup', 600, 400, { pointerType: 'touch' })
    frames()
    expect(nav.position.z).toBeCloseTo(-2.6 / 60)
    nav.joy = { x: 0, y: 1 }
    frames(60)
    expect(nav.position.z).toBeCloseTo(-2.6 / 60 - 1.7)
    nav.joy = { x: 0, y: 0 }
    const start = nav.position.z
    pointer('pointerdown', 550, 400, { pointerType: 'touch' })
    pointer('pointerdown', 650, 400, { pointerType: 'touch', id: 2 })
    pointer('pointermove', 660, 400, { pointerType: 'touch', id: 2 })
    expect(nav.position.z - start).toBeCloseTo(-0.4)
  })

  it('clears keys on blur and ignores repeats of browser shortcuts and input while touring', () => {
    walk()
    expect(key('KeyW', 'keydown', { ctrlKey: true }).defaultPrevented).toBe(false)
    frames(60)
    expect(nav.position.z).toBe(0)
    key('KeyW')
    send(keys, 'blur', {})
    frames(60)
    expect(nav.position.z).toBe(0)
    nav.startTour()
    key('KeyW')
    wheel(-100)
    frames(60)
    expect(nav.position.z).toBe(0)
  })
})

it('keeps desktop plan drag as screen pan and tap-to-enter', () => {
  nav.jumpTo(plan, { immediate: true, fit: false })
  const start = nav.snapshot()
  pointer('pointerdown', 600, 400)
  pointer('pointermove', 630, 420, { dx: 30, dy: 20 })
  pointer('pointerup', 630, 420)
  const end = nav.snapshot()
  expect(end.orbitEndTarget.distanceTo(start.orbitTarget)).toBeGreaterThan(0.2)
  expect(end.orbitEndPosition.distanceTo(end.orbitEndTarget)).toBeCloseTo(start.orbitPosition.distanceTo(start.orbitTarget))
  rayHit(0, 0, -2)
  pointer('pointerdown', 600, 400)
  pointer('pointerup', 600, 400)
  frames(80)
  expect(nav.mode).toBe('walk')
})
