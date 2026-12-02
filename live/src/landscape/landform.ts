import * as THREE from 'three'

export const LANDFORM_PERIOD = 192
const radiansPerMetre = 2 * Math.PI / LANDFORM_PERIOD

/** A branching, downslope drainage pattern shared by the bluff, its surface and scrub. */
export function gullyAt(across: number, along: number): number {
  const u = across * radiansPerMetre, v = along * radiansPerMetre
  const bend = u + 0.14 * Math.sin(2 * u - 3 * v) + 0.08 * Math.sin(5 * v + 3 * u)
  const channel = Math.max(0, Math.cos(8 * bend + Math.sin(2 * v)))
  const feeder = Math.max(0, Math.cos(19 * bend - 4 * v + 0.64 * Math.sin(5 * v)))
  return channel ** 4 * 0.76 + feeder ** 7 * (0.10 + 0.14 * channel)
}

function noise(u: number, v: number, cells: number): number {
  const x = Math.floor(u * cells), z = Math.floor(v * cells)
  const fx = u * cells - x, fz = v * cells - z
  const hash = (i: number, j: number) => {
    const a = (i % cells + cells) % cells, b = (j % cells + cells) % cells
    const n = Math.imul(a + 1, 0x45d9f3b) ^ Math.imul(b + 17, 0x27d4eb2d)
    return (Math.imul(n ^ (n >>> 16), 0x45d9f3b) >>> 24) / 255
  }
  const { lerp } = THREE.MathUtils
  const tx = fx * fx * (3 - 2 * fx), tz = fz * fz * (3 - 2 * fz)
  return lerp(lerp(hash(x, z), hash(x + 1, z), tx), lerp(hash(x, z + 1), hash(x + 1, z + 1), tx), tz)
}

let relief: THREE.DataTexture | undefined

/** Filterable macro colour, cover, rill mask and signed relief, generated once for all sites. */
export function* landformTextureSlices(): Generator<void, THREE.DataTexture> {
  if (relief) return relief
  const side = 256
  const data = new Uint8Array(side * side * 4)
  for (let j = 0; j < side; j++) {
    if (j % 8 === 0) yield
    for (let i = 0; i < side; i++) {
      const u = (i + 0.5) / side, v = (j + 0.5) / side
      const du = (noise(u, v, 5) - 0.5) * 0.11
      const dv = (noise(v, u + 0.38, 6) - 0.5) * 0.11
      const broad = noise(u + du, v + dv, 7)
      const cover = noise(u + du + 0.32, v + dv, 29) * 0.68 + noise(u, v, 59) * 0.32
      const ridge = 1 - Math.abs(2 * noise(u + du, v + dv, 18) - 1)
      const gully = gullyAt(u * LANDFORM_PERIOD, v * LANDFORM_PERIOD)
      const k = (j * side + i) * 4
      data[k] = Math.round(255 * broad)
      data[k + 1] = Math.round(255 * cover)
      data[k + 2] = Math.round(255 * gully)
      data[k + 3] = Math.round(255 * (0.48 + 0.18 * ridge + 0.16 * cover - 0.36 * gully))
    }
  }
  if (relief) return relief
  const texture = new THREE.DataTexture(data, side, side)
  texture.name = 'Ground.Landform'
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return relief = texture
}
