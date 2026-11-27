import * as THREE from 'three'
import type { HomeSpec } from '../model/spec'
import { segmentDistance } from '../landscape/groundMaterial'
import type { GroundFn } from '../landscape/terrain'
import type { Quality } from './quality'

interface Fixture {
  position: THREE.Vector3
  size: THREE.Vector3
  target: THREE.Vector3
  angle: number
  range: number
  intensity: number
}

/** A few shielded fixtures per site, with a fixed draw budget and no extra shadow maps. */
export class LandscapeLights extends THREE.Group {
  private readonly lights = new THREE.Group()
  private readonly spots: { light: THREE.SpotLight; intensity: number }[] = []
  private readonly body = new THREE.MeshStandardMaterial({ color: '#36342e', roughness: 0.72, metalness: 0.3 })
  private readonly lens = new THREE.MeshStandardMaterial({ color: '#ab9c80', emissive: '#ffd0a0', emissiveIntensity: 0 })
  private readonly box = new THREE.BoxGeometry(1, 1, 1)

  constructor(spec: HomeSpec, ground: GroundFn, tier: Quality['tier']) {
    super()
    this.name = 'Landscape lighting'
    const paths: Fixture[] = []
    for (const path of spec.site.paths ?? []) {
      if (path.kind === 'drive' || path.width > 3) continue
      // Keep the side constant through bends and carry spacing across segment boundaries.
      let along = 1.05
      for (let i = 1; i < path.pts.length; i++) {
        const [ax, az] = path.pts[i - 1]
        const dx = path.pts[i][0] - ax, dz = path.pts[i][1] - az
        const length = Math.hypot(dx, dz)
        const edge = path.width * 0.5 + 0.25
        for (; along < length; along += 3.1) {
          const cx = ax + dx * along / length, cz = az + dz * along / length
          const x = cx - dz / length * edge, z = cz + dx / length * edge
          if (spec.site.paths?.some((p) => p.pts.some((b, j) =>
            j > 0 && segmentDistance(x, z, p.pts[j - 1], b) < p.width * 0.5 + 0.14))) continue
          const y = ground(x, z)
          paths.push({
            position: new THREE.Vector3(x, y + 0.33, z), size: new THREE.Vector3(0.09, 0.38, 0.09),
            target: new THREE.Vector3(cx, ground(cx, cz) + 0.015, cz),
            angle: Math.PI / 3, range: 1.9, intensity: 0.75,
          })
        }
        along -= length
      }
    }
    const stairs: Fixture[] = []
    for (const platform of spec.platforms ?? []) {
      for (const stair of platform.stairs ?? []) {
        const dx = stair.to[0] - stair.from[0], dz = stair.to[1] - stair.from[1]
        const run = Math.hypot(dx, dz)
        const rise = platform.top - ground(...stair.to)
        if (run < 0.1 || rise < 0.1) continue
        const count = Math.max(1, Math.round(rise / 0.175))
        for (let i = Math.min(1, count - 1); i < count; i += 5) {
          const t = (i + 0.5) / count
          const x = stair.from[0] + dx * t, z = stair.from[1] + dz * t
          const y = platform.top - rise * i / count
          const edge = stair.width * 0.5 - 0.075
          stairs.push({
            position: new THREE.Vector3(x - dz / run * edge, y + 0.12, z + dx / run * edge),
            size: new THREE.Vector3(0.08, 0.16, 0.08), target: new THREE.Vector3(x, y + 0.01, z),
            angle: 1.05, range: 2.0, intensity: 2.5,
          })
        }
      }
    }
    const hero = spec.views.find((view) => view.id === 'hero') ?? spec.views[0]
    const distance = (x: number, z: number) => Math.hypot(x - hero.target[0], z - hero.target[2])
    const trees = [...(spec.site.trees ?? [])].sort((a, b) => distance(a.x, a.z) - distance(b.x, b.z)).slice(0, 3)
    const uplights = trees.map(({ x, z }): Fixture => {
      const y = ground(x + 0.8, z)
      return {
        position: new THREE.Vector3(x + 0.8, y + 0.09, z), size: new THREE.Vector3(0.13, 0.09, 0.13),
        target: new THREE.Vector3(x, ground(x, z) + 3.1, z), angle: 0.5, range: 10, intensity: 36,
      }
    })
    const towardEye = new THREE.Vector2(hero.pos[0] - hero.target[0], hero.pos[2] - hero.target[2]).normalize()
    const bed = (spec.site.beds ?? []).filter(({ poly }) => poly.length >= 3).map(({ poly }) => {
      const center = new THREE.Vector2()
      for (const [x, z] of poly) {
        center.x += x
        center.y += z
      }
      center.divideScalar(poly.length)
      const offset = center.clone().sub(new THREE.Vector2(hero.target[0], hero.target[2]))
      const depth = offset.dot(towardEye)
      return { center, depth, score: Math.abs(offset.cross(towardEye)) + Math.abs(depth - 5) * 0.6 }
    }).filter(({ depth }) => depth > 0).sort((a, b) => a.score - b.score)[0]
    const planting: Fixture[] = []
    if (bed) {
      const { x, y: z } = bed.center
      const origin = bed.center.clone().addScaledVector(towardEye, 1.1)
      planting.push({
        position: new THREE.Vector3(origin.x, ground(origin.x, origin.y) + 0.16, origin.y),
        size: new THREE.Vector3(0.11, 0.12, 0.11),
        target: new THREE.Vector3(x, ground(x, z) + 0.5, z), angle: 0.67, range: 4.7, intensity: 7,
      })
    }
    const pathLimit = tier === 'high' ? 4 : tier === 'medium' || !bed ? 2 : 1
    const keep = (fixtures: Fixture[], count: number) => {
      if (fixtures.length <= count) return fixtures
      if (count === 1) return [fixtures[Math.floor(fixtures.length / 2)]]
      return Array.from({ length: count }, (_, i) => fixtures[Math.round(i * (fixtures.length - 1) / (count - 1))])
    }
    const pathFixtures = keep(paths, 8)
    const stairFixtures = keep(stairs, 4)
    const fixtures = [...pathFixtures, ...stairFixtures, ...uplights, ...planting]
    if (fixtures.length) {
      const housings = new THREE.InstancedMesh(this.box, this.body, fixtures.length)
      const lenses = new THREE.InstancedMesh(this.box, this.lens, fixtures.length)
      const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion()
      fixtures.forEach(({ position, size }, index) => {
        const body = position.clone().add(new THREE.Vector3(0, -size.y * 0.35, 0))
        housings.setMatrixAt(index, matrix.compose(body, rotation, size))
        const tip = body.add(new THREE.Vector3(0, size.y * 0.39, 0))
        const window = new THREE.Vector3(size.x * 1.015, Math.min(0.028, size.y * 0.23), size.z * 1.015)
        lenses.setMatrixAt(index, matrix.compose(tip, rotation, window))
      })
      this.add(housings, lenses)
    }
    const lit = [
      ...keep(pathFixtures, pathLimit),
      ...keep(stairFixtures, tier === 'high' ? 3 : 1),
      ...uplights.slice(0, tier === 'high' ? 3 : 1),
      ...planting,
    ]
    for (const fixture of lit) {
      const light = new THREE.SpotLight('#ffd2a5', 0, fixture.range, fixture.angle, 0.82, 2)
      light.position.copy(fixture.position)
      light.target.position.copy(fixture.target)
      this.lights.add(light, light.target)
      this.spots.push({ light, intensity: fixture.intensity })
    }
    this.lights.visible = false
    this.add(this.lights)
  }

  setLevel(level: number, active: boolean): void {
    this.lens.emissiveIntensity = 1.65 * level
    this.lights.visible = active
    for (const { light, intensity } of this.spots) light.intensity = level * intensity
  }

  dispose(): void {
    this.box.dispose()
    this.body.dispose()
    this.lens.dispose()
    for (const child of this.children) if (child instanceof THREE.InstancedMesh) child.dispose()
    this.clear()
  }
}
