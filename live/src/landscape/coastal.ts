import * as THREE from 'three'
import { mulberry } from '../builder/geo'
import { coastalAlphaCutoff, coastalTexture } from './coastalTextures'
import type { CoastalTexture } from './coastalTextures'
import { windUniforms } from './lawn'

type V3 = THREE.Vector3
type RGB = [number, number, number]
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = v3(0, 1, 0)
const WHITE: RGB = [1, 1, 1]
const hex = (value: string): RGB => {
  const color = new THREE.Color(value)
  return [color.r, color.g, color.b]
}
const mix = (a: RGB, b: RGB, t: number): RGB => [
  THREE.MathUtils.lerp(a[0], b[0], t), THREE.MathUtils.lerp(a[1], b[1], t), THREE.MathUtils.lerp(a[2], b[2], t),
]
const shade = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k]
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

class PlantGeometry {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly colors: number[] = []
  private readonly uvs: number[] = []
  private readonly flex: number[] = []
  private readonly indices: number[] = []

  vertex(p: V3, n: V3, color: RGB, u = 0, v = 0, flex = 0): number {
    this.positions.push(p.x, p.y, p.z)
    this.normals.push(n.x, n.y, n.z)
    this.colors.push(...color)
    this.uvs.push(u, v)
    this.flex.push(flex)
    return this.positions.length / 3 - 1
  }

  private tri(a: number, b: number, c: number): void {
    this.indices.push(a, b, c)
  }

  strip(rows: number[][]): void {
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1]
      for (let j = 0; j < a.length - 1; j++) {
        this.tri(a[j], a[j + 1], b[j])
        this.tri(a[j + 1], b[j + 1], b[j])
      }
    }
  }

  tube(points: V3[], radii: number[], sides: number, color: (t: number, u: number) => RGB): void {
    const rings = points.map((p, i) => {
      const tangent = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(0, i - 1)]).normalize()
      const side = v3().crossVectors(tangent, Math.abs(tangent.y) > 0.93 ? v3(1, 0, 0) : UP).normalize()
      const other = v3().crossVectors(side, tangent)
      const t = i / (points.length - 1)
      return Array.from({ length: sides + 1 }, (_, j) => {
        const u = j / sides
        const angle = u * Math.PI * 2
        const normal = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(other, Math.sin(angle))
        return this.vertex(p.clone().addScaledVector(normal, radii[i]), normal, color(t, u), u, t)
      })
    })
    for (let i = 0; i < rings.length - 1; i++) {
      const a = rings[i], b = rings[i + 1]
      for (let j = 0; j < sides; j++) {
        this.tri(a[j], b[j], a[j + 1])
        this.tri(a[j + 1], b[j], b[j + 1])
      }
    }
  }

  /** A folded blade with a rounded shoulder and a point. Bend is the tip's vertical offset in leaf lengths. */
  leaf(base: V3, dir: V3, side: V3, length: number, width: number, bend: number, root: RGB, tip: RGB, paddle = false): void {
    const rows: number[][] = []
    const profile = paddle ? [[0, 0.12], [0.20, 0.76], [0.50, 1.0], [0.82, 0.66]]
      : [[0, 0.45], [0.30, 1], [0.63, 0.57]]
    for (const [t, shape] of profile) {
      const center = base.clone().addScaledVector(dir, length * t)
      center.y += bend * length * t * t
      const tangent = dir.clone().addScaledVector(UP, 2 * bend * t).normalize()
      const normal = v3().crossVectors(side, tangent).normalize()
      const color = mix(root, tip, t)
      const lip = side.clone().multiplyScalar(width * shape * 0.5)
      const fold = width * shape * (paddle ? 0.12 : 0.24)
      rows.push([
        this.vertex(center.clone().sub(lip), normal.clone().addScaledVector(side, paddle ? -0.2 : 0.25).normalize(), shade(color, 0.91)),
        this.vertex(center.clone().addScaledVector(normal, paddle ? fold : -fold), normal, shade(color, 1.11)),
        this.vertex(center.clone().add(lip), normal.clone().addScaledVector(side, paddle ? 0.2 : -0.25).normalize(), shade(color, 0.96)),
      ])
    }
    this.strip(rows)
    const point = base.clone().addScaledVector(dir, length)
    point.y += bend * length
    const end = this.vertex(point, v3().crossVectors(side, dir.clone().addScaledVector(UP, 2 * bend)).normalize(), tip)
    const last = rows[rows.length - 1]
    this.tri(last[0], last[1], end)
    this.tri(last[1], last[2], end)
  }

  geometry(computeNormals = false): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geometry.setAttribute('foliageFlex', new THREE.Float32BufferAttribute(this.flex, 1))
    geometry.setIndex(this.indices)
    if (computeNormals) geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    geometry.boundingSphere!.radius += 0.18
    return geometry
  }
}

export interface CoastalPart {
  geometry: THREE.BufferGeometry
  texture?: CoastalTexture
}

function frond(g: PlantGeometry, base: V3, angle: number, length: number, width: number, lift: number,
  endY: number, tilt: number, segments: number, color: RGB, kind: 'fan' | 'feather' | 'dead'): void {
  const dir = v3(Math.cos(angle), 0, Math.sin(angle))
  const side = v3(-dir.z, 0, dir.x)
  const across = side.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(UP, Math.sin(tilt))
  const isFan = kind !== 'feather'
  const rows = Array.from({ length: segments + 1 }, (_, i) => {
    const t = i / segments
    const center = base.clone().addScaledVector(dir, length * t)
    center.y += lift * Math.sin(t * Math.PI * 0.84) + endY * t * t
    const v = isFan ? (kind === 'dead' ? 0 : 0.5) + (0.003 + t * 0.494) : 0.002 + t * 0.996
    return [-0.5, 0, 0.5].map((u) => {
      const position = center.clone().addScaledVector(across, u * width)
      // The leaflets hang off the rachis, particularly toward the old frond tips.
      position.y -= Math.abs(u) * width * (kind === 'feather' ? 0.26 : 0.13) * Math.sin(Math.PI * t * 0.86)
      return g.vertex(position, UP, shade(color, 0.85 + 0.17 * t), u + 0.5, v, t * t)
    })
  })
  g.strip(rows)
}

function palm(seed: number, height: number, detail: number, king: boolean): CoastalPart[] {
  const rnd = mulberry(seed * (king ? 6007 : 7919) + 11)
  const stem = new PlantGeometry(), foliage = new PlantGeometry()
  const size = height / (king ? 8.4 : 12)
  const angle = rnd() * Math.PI * 2
  const lean = (0.31 + rnd() * 0.81) * size
  const curve = (rnd() - 0.5) * 0.51 * size
  const heightVariation = 0.95 + rnd() * 0.10
  const trunkH = height * heightVariation * (king ? 0.88 : 0.91)
  const stations = Math.round(7 + detail * 11)
  const points: V3[] = [], radii: number[] = []
  for (let i = 0; i <= stations; i++) {
    const t = i / stations
    const x = lean * t ** 1.74
    const z = curve * Math.sin(t * Math.PI) * t
    points.push(v3(x * Math.cos(angle) - z * Math.sin(angle), trunkH * t, x * Math.sin(angle) + z * Math.cos(angle)))
    const base = (king ? 0.19 : 0.196) * size * (1 + 0.27 * Math.exp(-t * 25))
    const shaft = king && t > 0.87 ? 1 + Math.sin((t - 0.87) / 0.13 * Math.PI) * 0.18 : 1
    radii.push(base * (1 - t * (king ? 0.21 : 0.34)) * shaft)
  }
  stem.tube(points, radii, Math.round(6 + detail * 7), (t, u) => {
    const k = 0.89 + 0.09 * t + 0.052 * Math.sin(u * Math.PI * 4 + seed)
    return [k, k, k]
  })

  const top = points[stations]
  const phase = rnd() * Math.PI * 2
  const count = Math.round(king ? 7 + 24 * detail : 9 + 27 * detail)
  const segments = Math.round(3 + 5 * detail)
  for (let i = 0; i < count; i++) {
    const maturity = i / (count - 1)
    const a = phase + i * GOLDEN_ANGLE + (rnd() - 0.5) * 0.32
    const reach = (king ? 2.75 : 2.05) * size * (0.8 + 0.18 * Math.sin(maturity * Math.PI) + rnd() * 0.19)
    const lift = (king ? 0.55 : 0.31) + maturity * (king ? 0.74 : 0.85)
    const endY = (king ? -1.66 : -1.25) + maturity * (king ? 2.08 : 2.29) + (rnd() - 0.5) * 0.35
    const width = (king ? 0.89 : 1.93) * size * (0.86 + rnd() * 0.22)
    const base = top.clone().add(v3(Math.cos(a) * 0.065, (-0.20 + maturity * 0.46) * size, Math.sin(a) * 0.065))
    const tilt = (rnd() - 0.5) * (king ? 0.95 : 1.12)
    const k = 0.73 + 0.31 * rnd() + maturity * 0.13
    frond(foliage, base, a, reach, width, lift * size, endY * size, tilt, segments,
      [k * 1.01, k, k * 0.88], king ? 'feather' : 'fan')
  }
  if (!king) {
    const dry = Math.round(4 + 10 * detail)
    for (let i = 0; i < dry; i++) {
      const a = phase + i * GOLDEN_ANGLE + rnd() * 0.42
      const base = top.clone().add(v3(Math.cos(a) * 0.085, (-0.21 - 0.24 * rnd()) * size, Math.sin(a) * 0.085))
      frond(foliage, base, a, (0.42 + rnd() * 0.54) * size, (1.11 + rnd() * 0.34) * size, (0.08 + rnd() * 0.18) * size,
        -(1.13 + rnd() * 0.94) * size, (rnd() - 0.5) * 0.76, Math.max(3, segments - 2), shade(WHITE, 0.74 + 0.31 * rnd()), 'dead')
    }
  }
  return [
    { geometry: stem.geometry(), texture: king ? 'king-bark' : 'fan-bark' },
    { geometry: foliage.geometry(true), texture: king ? 'king' : 'fan' },
  ]
}

type ShrubKind = 'scrub' | 'lavender' | 'rosemary'

function shrub(seed: number, height: number, detail: number, kind: ShrubKind): CoastalPart[] {
  const rnd = mulberry(seed * 3581 + 17)
  const g = new PlantGeometry()
  const scrub = kind === 'scrub'
  const count = Math.round(scrub ? 12 + 43 * detail : 8 + 28 * detail)
  const spread = (kind === 'rosemary' ? 0.89 : scrub ? 0.61 : 0.59) * (0.90 + rnd() * 0.28)
  const gray = seed % 4 < 2
  const phase = rnd() * Math.PI * 2
  for (let i = 0; i < count; i++) {
    const a = phase + i * GOLDEN_ANGLE + (rnd() - 0.5) * 0.76
    const radial = v3(Math.cos(a), 0, Math.sin(a))
    const level = (i + 0.5) / count
    const bump = 0.90 + 0.13 * Math.sin(a * 3 + phase) + 0.12 * Math.sin(a * 5 - phase)
    const reach = spread * height * Math.sqrt(1 - level * level) * bump * (0.60 + rnd() * 0.36)
    const h = height * (0.13 + (scrub ? 0.49 : 0.64) * level + rnd() * 0.12)
    const center = radial.clone().multiplyScalar(reach)
    center.y = h
    const forward = radial.clone().multiplyScalar(0.77 - level * 0.56).addScaledVector(UP, 0.48 + level * 0.48).normalize()
    const across = v3().crossVectors(forward, radial).normalize()
    across.applyAxisAngle(forward, (rnd() - 0.5) * 2.7)
    const normal = scrub ? UP.clone().addScaledVector(radial, 0.34 + level * 0.23).normalize()
      : v3().crossVectors(across, forward).lerp(radial, 0.52).addScaledVector(UP, 0.42).normalize()
    const length = height * (scrub ? 0.39 : 0.55) * (0.68 + 0.53 * rnd())
    const wide = length * (scrub ? 1.22 : 0.92) * (0.79 + 0.35 * rnd())
    const root = center.clone().addScaledVector(forward, -length * 0.57)
    root.y = Math.max(0.006, root.y)
    const tip = root.clone().addScaledVector(forward, length)
    const brightness = 0.72 + level * 0.22 + rnd() * 0.19
    const tint: RGB = gray && scrub ? [brightness * 0.80, brightness * 0.93, brightness * 1.07] : shade(WHITE, brightness)
    const alternate = scrub ? (gray ? i % 5 === 0 : i % 5 !== 0) : rnd() < 0.45
    const start = alternate ? 0.503 : 0.003
    const rows = [root, tip].map((point, row) => [-0.5, 0.5].map((u) =>
      g.vertex(point.clone().addScaledVector(across, wide * u), normal, shade(tint, row ? 1.06 : scrub ? 0.80 : 0.69),
        start + (u + 0.5) * 0.494, 0.008 + row * 0.984, row * height * 0.24),
    ))
    g.strip(rows)
  }
  return [{ geometry: g.geometry(), texture: kind }]
}

function succulent(seed: number, height: number, detail: number, aloe: boolean): CoastalPart[] {
  const rnd = mulberry(seed * (aloe ? 1231 : 1117) + 9)
  const g = new PlantGeometry()
  const count = Math.round((aloe ? 11 : 15) + detail * (aloe ? 8 : 10))
  const root = hex(aloe ? '#355936' : '#426763')
  const tip = hex(aloe ? '#739365' : '#87a89e')
  for (let i = 0; i < count; i++) {
    const age = i / (count - 1)
    const a = i * GOLDEN_ANGLE + (rnd() - 0.5) * 0.21
    const elev = 1.41 - age * (aloe ? 0.86 : 0.96) + (rnd() - 0.5) * 0.15
    const dir = v3(Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev))
    const side = v3(-Math.sin(a), 0, Math.cos(a))
    const length = height * (0.52 + 0.61 * age + rnd() * 0.16)
    const width = height * (aloe ? 0.127 : 0.212) * (0.66 + age * 0.32 + rnd() * 0.15)
    const base = v3(Math.cos(a) * age * 0.041, 0.027 + (1 - age) * height * 0.10, Math.sin(a) * age * 0.041)
    const bend = aloe ? -0.18 - age * 0.33 : -0.19 + age * 0.069
    g.leaf(base, dir, side, length, width, bend, shade(root, 0.86 + rnd() * 0.27), shade(tip, 0.88 + rnd() * 0.22))
  }
  if (aloe && seed % 4 !== 0) {
    const stemColor = hex('#745443')
    const top = v3(0.09, height * 1.46, 0.058)
    const p = v3(0, height * 0.36, 0)
    g.tube([p, p.clone().lerp(top, 0.48), top], [0.014, 0.010, 0.004], 5, () => stemColor)
    const bloom = hex('#c45d3c'), burnt = hex('#8e2c21'), lit = hex('#e79f59')
    const buds = 14
    for (let i = 0; i < buds; i++) {
      const t = i / (buds - 1)
      const a = i * GOLDEN_ANGLE
      const dir = v3(Math.cos(a) * 0.77, -0.60 + t * 0.34, Math.sin(a) * 0.77).normalize()
      const side = v3(-Math.sin(a), 0, Math.cos(a))
      const base = p.clone().lerp(top, 0.67 + 0.32 * t)
      g.leaf(base, dir, side, height * (0.15 - t * 0.058), 0.024, -0.22, mix(burnt, bloom, t), mix(lit, bloom, t))
    }
  }
  return [{ geometry: g.geometry() }]
}

function birdOfParadise(seed: number, height: number, detail: number): CoastalPart[] {
  const rnd = mulberry(seed * 1451 + 21), g = new PlantGeometry()
  const n = Math.round(5 + 5 * detail)
  const green = hex('#465c32'), root = hex('#35562e'), tip = hex('#739659')
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN_ANGLE + rnd() * 0.5
    const radial = v3(Math.cos(a), 0, Math.sin(a))
    const side = v3(-radial.z, 0, radial.x)
    const base = radial.clone().multiplyScalar(rnd() * 0.15)
    const tilt = 0.21 + rnd() * 0.59
    const spread = tilt * height * (0.43 + rnd() * 0.16)
    const top = base.clone().addScaledVector(radial, spread).addScaledVector(UP, height * (0.36 + rnd() * 0.31))
    const knee = base.clone().lerp(top, 0.51).addScaledVector(radial, -spread * 0.2)
    g.tube([base, knee, top], [0.015, 0.013, 0.008], 4, () => green)
    const dir = radial.clone().multiplyScalar(0.55 + tilt * 0.62).addScaledVector(UP, 0.75 + rnd() * 0.47).normalize()
    side.applyAxisAngle(dir, (rnd() - 0.5) * 1.24)
    g.leaf(top, dir, side, height * (0.42 + rnd() * 0.20), height * (0.125 + rnd() * 0.052), -0.44,
      shade(root, 0.86 + rnd() * 0.24), shade(tip, 0.85 + rnd() * 0.23), true)
  }
  const bloom = 2 + seed % 2
  for (let i = 0; i < bloom; i++) {
    const a = (i + 0.3 * rnd()) * GOLDEN_ANGLE
    const nose = v3(Math.cos(a), 0, Math.sin(a))
    const side = v3(-nose.z, 0, nose.x)
    const base = nose.clone().multiplyScalar(0.08 + rnd() * 0.12)
    const top = base.clone().addScaledVector(nose, height * (0.17 + rnd() * 0.19)).addScaledVector(UP, height * (0.76 + rnd() * 0.24))
    g.tube([base, base.clone().lerp(top, 0.52), top], [0.014, 0.012, 0.009], 4, () => green)
    const beak = nose.clone().addScaledVector(UP, -0.11).normalize()
    g.leaf(top, beak, side, 0.24, 0.038, 0.075, hex('#535234'), hex('#686c43'))
    const keel = top.clone().addScaledVector(nose, 0.047).addScaledVector(UP, 0.011)
    for (let j = 0; j < 3; j++) {
      const launch = nose.clone().multiplyScalar(0.30 + j * 0.30).addScaledVector(UP, 0.96 - j * 0.19).normalize()
      g.leaf(keel.clone().addScaledVector(nose, j * 0.025), launch, side, 0.15 + j * 0.017, 0.030, -0.075, hex('#c06525'), hex('#ebb141'))
    }
    g.leaf(keel.clone().addScaledVector(nose, 0.068), nose.clone().addScaledVector(UP, 0.48).normalize(), side, 0.15, 0.022, 0.19, hex('#433765'), hex('#526aa6'))
  }
  return [{ geometry: g.geometry() }]
}

interface ProcDef {
  make: (seed: number, height: number, detail: number) => CoastalPart[]
  height: number
  variants: number
}

export const PROC_SPECIES: Record<string, ProcDef> = {
  palm: { make: (seed, h, detail) => palm(seed, h, detail, false), height: 12, variants: 4 },
  kingPalm: { make: (seed, h, detail) => palm(seed, h, detail, true), height: 8.4, variants: 3 },
  chaparral: { make: (seed, h, detail) => shrub(seed, h, detail, 'scrub'), height: 1.45, variants: 4 },
  agave: { make: (seed, h, detail) => succulent(seed, h, detail, false), height: 0.82, variants: 3 },
  aloe: { make: (seed, h, detail) => succulent(seed, h, detail, true), height: 0.68, variants: 3 },
  birdOfParadise: { make: birdOfParadise, height: 1.42, variants: 3 },
  lavender: { make: (seed, h, detail) => shrub(seed, h, detail, 'lavender'), height: 0.66, variants: 3 },
  rosemary: { make: (seed, h, detail) => shrub(seed, h, detail, 'rosemary'), height: 0.60, variants: 3 },
}

export function addLeafTransmission(shader: THREE.WebGLProgramParametersWithUniforms): void {
  const lighting = THREE.ShaderChunk.lights_fragment_begin.replace(
    /(#if \( NUM_DIR_LIGHTS > 0 \).*?)(\bRE_Direct\( directLight)/s,
    `$1
      // Use the same shadowed irradiance as the direct BRDF. Wrap the terminator
      // and let strongly backlit leaves transmit more red and green than blue.
      float leafCosine = dot(geometryNormal, directLight.direction);
      float wrapped = saturate((leafCosine + 0.44) / 1.44);
      float forward = saturate(dot(-geometryViewDir, directLight.direction));
      float transmission = (0.32 + 0.68 * abs(leafCosine)) * pow4(forward);
      vec3 leafScatter = vec3(0.40, 0.43, 0.28) * max(0.0, wrapped - saturate(leafCosine))
        + vec3(0.37, 0.30, 0.09) * transmission;
      reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(material.diffuseColor) * leafScatter;
      $2`,
  )
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', lighting)
}

/** Object-space dither over the coverage ramp on targets without MSAA. */
export function addLeafCoverage(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <alphatest_fragment>', `
      #ifdef USE_ALPHAHASH
        float width = clamp(fwidth(diffuseColor.a) * 0.72, 0.025, 0.20);
        diffuseColor.a = smoothstep(alphaTest - width, alphaTest + width, diffuseColor.a);
      #else
        #include <alphatest_fragment>
      #endif`)
}

/** Flex is zero at the plant's base and stays unchanged when a bed is batched. */
export function addFoliageWind(shader: THREE.WebGLProgramParametersWithUniforms, amplitude: number): void {
  Object.assign(shader.uniforms, windUniforms)
  shader.vertexShader = `
    attribute float foliageFlex;
    uniform float uTime;
    uniform float uWind;
    varying float vLeafTint;
  ` + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    #if defined USE_INSTANCING || defined USE_INSTANCING_INDIRECT
      vec2 origin = instanceMatrix[3].xz;
    #else
      vec2 origin = (modelMatrix * vec4(position, 1.0)).xz;
    #endif
    float phase = dot(origin, vec2(0.31, 0.19));
    float wave = sin(uTime * 1.55 + phase);
    transformed += vec3(0.78, 0.24, -0.62) * (wave * uWind * foliageFlex * ${amplitude.toFixed(3)});
    vLeafTint = sin(dot(origin, vec2(0.91, -1.47))) * 0.5 + 0.5;`)
  shader.fragmentShader = 'varying float vLeafTint;\n' + shader.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= mix(vec3(0.88, 0.95, 0.95), vec3(1.10, 1.04, 0.84), vLeafTint);`)
}

const materials = new Map<string, THREE.MeshStandardMaterial>()
export function procMaterial(texture: CoastalTexture | undefined, multisample: boolean): THREE.MeshStandardMaterial {
  const foliage = texture !== undefined && !texture.endsWith('-bark')
  const spray = texture === 'scrub' || texture === 'lavender' || texture === 'rosemary'
  const key = (texture ?? 'solid') + (foliage && multisample ? ':msaa' : '')
  const cached = materials.get(key)
  if (cached) return cached
  const map = texture ? coastalTexture(texture) : null
  const material = new THREE.MeshStandardMaterial({
    name: 'coastal:' + (texture ?? 'solid'),
    vertexColors: true,
    roughness: texture ? 0.88 : 0.77,
    side: texture?.endsWith('-bark') ? THREE.FrontSide : THREE.DoubleSide,
    map,
    alphaTest: foliage ? coastalAlphaCutoff(texture) : 0,
    alphaToCoverage: foliage && multisample,
    alphaHash: foliage && !multisample,
    color: new THREE.Color().setScalar(foliage ? 0.68 : 1),
  })
  if (foliage) {
    material.onBeforeCompile = (shader) => {
      addFoliageWind(shader, 0.105)
      addLeafTransmission(shader)
      addLeafCoverage(shader)
      if (spray) {
        // Shade the branch spray from the outside of the bush on either side of its card.
        const normal = THREE.ShaderChunk.normal_fragment_begin.replace(
          'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;',
          'float faceDirection = 1.0;',
        )
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', normal)
      }
    }
    material.customProgramCacheKey = () => spray ? 'coastal-spray' : 'coastal-frond'
  }
  materials.set(key, material)
  return material
}

export type CoastalDetail = 'near' | 'mobile' | 'far'
const DETAIL: Record<CoastalDetail, number> = { near: 1, mobile: 0.77, far: 0.46 }
const variants = new Map<string, CoastalPart[][]>()
export function procVariants(species: string, detail: CoastalDetail): CoastalPart[][] {
  const key = species + ':' + detail
  let cached = variants.get(key)
  if (!cached) {
    const def = PROC_SPECIES[species]
    cached = Array.from({ length: def.variants }, (_, i) => def.make(i + 1, def.height, DETAIL[detail]))
    variants.set(key, cached)
  }
  return cached
}
