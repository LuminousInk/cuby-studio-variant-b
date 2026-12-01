import * as THREE from 'three'
import type { Hearth } from '../furniture/hearths'

// Two strips and the horizontal ember bed share a geometry and one additive draw.
// The second strip is collapsed for enclosed fireboxes.
const vertexShader = /* glsl */ `
  attribute float card;
  uniform float crossed;
  varying vec2 fireUv;
  varying float fireCard;
  void main() {
    fireUv = uv;
    fireCard = card;
    vec3 p = position;
    if (card == 1.0 && crossed < 0.5) p = vec3(0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform float time;
  uniform float strength;
  varying vec2 fireUv;
  varying float fireCard;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
  }

  void main() {
    vec2 v = fireUv;
    float opacity;
    vec3 color;
    if (fireCard > 1.5) {
      vec2 p = (v - 0.5) * 2.0;
      float edge = 1.0 - smoothstep(0.25, 1.0, dot(p, p));
      float coals = noise(v * vec2(34.0, 7.0));
      opacity = edge * smoothstep(0.47, 0.89, coals) * (0.28 + 0.25 * noise(vec2(v.x * 11.0, time)));
      color = vec3(1.0, 0.14 + 0.27 * coals, 0.018);
    } else {
      float y = v.y;
      float x = v.x * 16.0 + fireCard * 5.67;
      float curl = noise(vec2(x * 0.65, y * 5.0 - time * 3.6));
      float drift = x + (curl - 0.5) * (0.16 + y * 1.5);
      float rise = noise(vec2(drift * 1.15, y * 2.9 - time * 1.9));
      float body = noise(vec2(drift * 1.5 + 4.0, y * 3.7 - time * 3.1));
      float heat = 0.93 * rise + 0.37 * body - y * 0.87;
      float tongue = smoothstep(0.37, 0.64, heat);
      float edge = smoothstep(0.0, 0.13, v.x) * (1.0 - smoothstep(0.87, 1.0, v.x));
      opacity = edge * tongue * smoothstep(0.0, 0.09, y) * (1.0 - smoothstep(0.61, 1.0, y));
      float core = smoothstep(0.48, 0.84, heat) * (1.0 - smoothstep(0.24, 0.68, y));
      color = mix(vec3(1.0, 0.22, 0.025), vec3(1.8, 1.11, 0.38), core);
    }
    gl_FragColor = vec4(color, opacity * strength);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function flameCards(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0,
    0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5,
    -0.5, 0.025, -0.5, 0.5, 0.025, -0.5, 0.5, 0.025, 0.5, -0.5, 0.025, 0.5,
  ], 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
  ], 2))
  geometry.setAttribute('card', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2], 1))
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11])
  return geometry
}

interface Fire {
  hearth: Hearth
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  center: THREE.Vector3
  forward: THREE.Vector3
  bounds: THREE.Sphere
}

export class Firelight {
  readonly group = new THREE.Group()
  private readonly geometry = flameCards()
  private readonly light = new THREE.PointLight('#ff9442', 0, 2.0, -0.28)
  private readonly time = new THREE.Uniform(0)
  private readonly strength = new THREE.Uniform(0)
  private readonly frustum = new THREE.Frustum()
  private readonly matrix = new THREE.Matrix4()
  private readonly lastPosition = new THREE.Vector3()
  private readonly difference = new THREE.Vector3()
  private readonly ray = new THREE.Raycaster()
  private readonly hits: THREE.Intersection[] = []
  private readonly fires: Fire[] = []
  private occluders: THREE.Object3D[] = []
  private closest: Fire | undefined
  private lastCull = -Infinity
  private lastPose = new THREE.Matrix4()
  private lastProjection = new THREE.Matrix4()
  private cullDirty = true

  constructor() {
    this.group.name = 'firelight'
    this.group.visible = false
    this.group.add(this.light)
  }

  setHearths(hearths: Hearth[], shell: THREE.Object3D[]): void {
    for (const { mesh } of this.fires) {
      mesh.removeFromParent()
      mesh.material.dispose()
    }
    this.fires.length = 0
    this.halt()
    this.occluders = hearths.length ? shell : []
    for (const hearth of hearths) {
      const material = new THREE.ShaderMaterial({
        uniforms: { time: this.time, strength: this.strength, crossed: new THREE.Uniform(Number(hearth.open)) },
        vertexShader, fragmentShader, blending: THREE.AdditiveBlending, transparent: true,
        depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      })
      const mesh = new THREE.Mesh(this.geometry, material)
      mesh.name = 'hearth flame'
      mesh.position.copy(hearth.origin)
      mesh.rotation.y = hearth.heading
      mesh.scale.set(hearth.width, hearth.height, hearth.depth)
      mesh.visible = false
      const center = hearth.origin.clone().add(new THREE.Vector3(0, hearth.height * 0.38, 0))
      const forward = new THREE.Vector3(Math.sin(hearth.heading), 0, Math.cos(hearth.heading))
      const bounds = new THREE.Sphere(center, Math.hypot(hearth.width, hearth.height, hearth.depth) * 0.5)
      this.fires.push({ hearth, mesh, center, forward, bounds })
      this.group.add(mesh)
    }
  }

  halt(): void {
    this.group.visible = this.light.visible = false
    this.closest = undefined
    this.cullDirty = true
  }

  get active(): boolean { return this.group.visible }

  update(camera: THREE.Camera, dt: number, daylight: number, allow: boolean, animate: boolean): void {
    if (!this.fires.length) return
    if (!allow) { if (this.active) this.halt(); return }
    // Only reconsider the opaque shell when the camera has moved. The fragment
    // animation requires no raycasts, geometry uploads or light creation.
    if (this.cullDirty || !this.lastPose.equals(camera.matrixWorld) || !this.lastProjection.equals(camera.projectionMatrix)) {
      const now = performance.now()
      if (this.cullDirty || now - this.lastCull >= 85) {
        this.cull(camera)
        this.lastCull = now
      }
    }
    if (!this.closest) return
    if (animate) this.time.value = (this.time.value + dt) % 600
    this.strength.value = THREE.MathUtils.lerp(0.96, 0.58, daylight)
    const t = this.time.value
    const flicker = 0.87 + Math.sin(t * 7.3) * 0.08 + Math.sin(t * 13.9 + 0.35) * 0.05
    this.light.intensity = THREE.MathUtils.lerp(5.2, 1.7, daylight) * flicker
  }

  private cull(camera: THREE.Camera): void {
    this.cullDirty = false
    this.lastPose.copy(camera.matrixWorld)
    this.lastProjection.copy(camera.projectionMatrix)
    this.lastPosition.setFromMatrixPosition(camera.matrixWorld)
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let distance = Infinity
    this.closest = undefined
    for (const fire of this.fires) {
      const offset = this.difference.copy(this.lastPosition).sub(fire.center)
      const range = offset.lengthSq()
      fire.mesh.visible = range <= 18 ** 2 && (fire.hearth.open || offset.dot(fire.forward) > 0.07)
        && this.frustum.intersectsSphere(fire.bounds) && this.canSee(fire)
      if (fire.mesh.visible && range < distance) {
        distance = range
        this.closest = fire
      }
    }
    const fire = this.closest
    this.group.visible = this.light.visible = !!fire
    if (fire) {
      this.light.position.copy(fire.center)
      if (!fire.hearth.open) this.light.position.addScaledVector(fire.forward, 0.21)
    }
  }

  private canSee(fire: Fire): boolean {
    // Try either side of a linear hearth when a mullion or doorway hides its centre.
    for (const sample of [0, -0.34, 0.34]) {
      const side = sample * fire.hearth.width
      this.difference.copy(fire.center).sub(this.lastPosition)
      this.difference.x += fire.forward.z * side
      this.difference.z -= fire.forward.x * side
      const range = this.difference.length()
      this.ray.set(this.lastPosition, this.difference.normalize())
      this.ray.far = Math.max(0, range - 0.025)
      this.hits.length = 0
      this.ray.intersectObjects(this.occluders, false, this.hits)
      if (!this.hits.length) return true
    }
    return false
  }

  dispose(): void {
    this.setHearths([], [])
    this.light.dispose()
    this.geometry.dispose()
  }
}
