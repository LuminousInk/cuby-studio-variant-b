// Software fallback for runners whose WebGL driver stalls reading the atlas.
// The BVH and HDR environment are shared with the GPU diffuse integrator.
import * as THREE from 'three'

export async function traceOnCPU({ bvh, geometry, materials }, environment, atmosphere, xyz, nrm, samples, atlasWidth) {
  const { width, height, data } = environment.image
  const sky = Float32Array.from(data, THREE.DataUtils.fromHalfFloat)
  const indices = geometry.attributes.materialIndex
  const colors = materials.map((material) => material.color)
  const intensity = atmosphere.sunIrradiance, sun = atmosphere.sunDirection
  const environmentIntensity = 2.1
  const light = new Float32Array(xyz.length)
  const ray = new THREE.Ray()
  const normal = new THREE.Vector3(), surface = new THREE.Vector3(), tangent = new THREE.Vector3(), bitangent = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(1, 0, 0)
  const { origin, direction } = ray
  const cast = () => bvh.raycastFirst(ray, THREE.DoubleSide, 0.0001)
  let state = 1
  const random = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  for (let i = 0; i < xyz.length; i += 4) {
    if (i % 524288 === 0) {
      if (i) console.log(`  Traced ${Math.floor(100 * i / xyz.length)}% of the atlas`)
      await new Promise((done) => setTimeout(done, 0))
    }
    if (!xyz[i + 3]) continue
    const pixel = i / 4
    const x = pixel % atlasWidth, y = Math.floor(pixel / atlasWidth)
    // Trace the chart boundaries and a two-texel grid on broad surfaces.
    if ((x % 2 || y % 2) && x > 0 && x < atlasWidth - 1 && y > 0 && i + 4 * atlasWidth < xyz.length
        && xyz[i - 1] && xyz[i + 7] && xyz[i - 4 * atlasWidth + 3] && xyz[i + 4 * atlasWidth + 3]) continue
    surface.fromArray(xyz, i)
    state = Math.imul((i + 1) ^ 0x9e3779b9, 0x85ebca6b)
    let radiantR = 0, radiantG = 0, radiantB = 0
    for (let s = 0; s < samples; s++) {
      normal.fromArray(nrm, i).normalize()
      origin.copy(surface).addScaledVector(normal, 0.005)
      let tr = Math.PI, tg = Math.PI, tb = Math.PI
      let r = 0, g = 0, b = 0
      for (let depth = 0; depth < 5; depth++) {
        // Only rays that have left the receiver can carry direct sun as bounced light.
        const sunCosine = normal.dot(sun)
        if (depth > 0 && sunCosine > 0) {
          direction.copy(sun)
          if (!cast()) {
            const cosine = sunCosine / Math.PI
            r += tr * intensity.r * cosine
            g += tg * intensity.g * cosine
            b += tb * intensity.b * cosine
          }
        }
        const radius2 = (depth === 0 ? (s + random()) / samples : random())
        const radius = Math.sqrt(radius2), angle = random() * 2 * Math.PI
        tangent.crossVectors(normal, Math.abs(normal.y) < 0.99 ? up : right).normalize()
        bitangent.crossVectors(normal, tangent)
        direction.copy(normal).multiplyScalar(Math.sqrt(1 - radius2))
          .addScaledVector(tangent, Math.cos(angle) * radius).addScaledVector(bitangent, Math.sin(angle) * radius)
        const hit = cast()
        if (!hit) {
          const u = Math.atan2(direction.z, direction.x) / (2 * Math.PI) + 0.5
          const v = 1 - Math.acos(THREE.MathUtils.clamp(direction.y, -1, 1)) / Math.PI
          const x = Math.min(width - 1, Math.floor(u * width)), y = Math.min(height - 1, Math.floor(v * height))
          const pixel = 4 * (y * width + x)
          r += tr * sky[pixel] * environmentIntensity
          g += tg * sky[pixel + 1] * environmentIntensity
          b += tb * sky[pixel + 2] * environmentIntensity
          break
        }
        const albedo = colors[indices.getX(hit.face.a)]
        tr *= albedo.r; tg *= albedo.g; tb *= albedo.b
        if (Math.max(tr, tg, tb) < 0.01) break
        normal.copy(hit.face.normal)
        if (normal.dot(direction) > 0) normal.negate()
        origin.copy(hit.point).addScaledVector(normal, 0.0001 * (Math.max(Math.abs(hit.point.x), Math.abs(hit.point.y), Math.abs(hit.point.z)) + 1))
      }
      radiantR += Math.min(8, r); radiantG += Math.min(8, g); radiantB += Math.min(8, b)
    }
    light[i] = radiantR / samples
    light[i + 1] = radiantG / samples
    light[i + 2] = radiantB / samples
    light[i + 3] = 1
  }
  for (let i = 0; i < xyz.length; i += 4) {
    if (!xyz[i + 3] || light[i + 3]) continue
    const x = (i / 4) % atlasWidth
    let weightSum = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx < 0 || x + dx >= atlasWidth) continue
      const j = i + 4 * (dy * atlasWidth + dx)
      if (!light[j + 3]) continue
      const alignment = nrm[i] * nrm[j] + nrm[i + 1] * nrm[j + 1] + nrm[i + 2] * nrm[j + 2]
      const distance = (xyz[i] - xyz[j]) ** 2 + (xyz[i + 1] - xyz[j + 1]) ** 2 + (xyz[i + 2] - xyz[j + 2]) ** 2
      if (alignment < 0.9 || distance > 0.25) continue
      const w = 1 / (0.005 + distance)
      for (let c = 0; c < 3; c++) light[i + c] += light[j + c] * w
      weightSum += w
    }
    if (weightSum) for (let c = 0; c < 3; c++) light[i + c] /= weightSum
  }
  return light
}
