import * as THREE from 'three'
import { traceOnCPU } from './bake-lightmaps.cpu.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { PathTracingSceneGenerator } from 'three-gpu-pathtracer'
import { BVHShaderGLSL, MeshBVHUniformStruct, UIntVertexAttributeTexture } from 'three-mesh-bvh'
import { EquirectHdrInfoUniform } from '@bake-tracer/uniforms/EquirectHdrInfoUniform.js'
import { equirect_struct } from '@bake-tracer/shader/structs/equirect_struct.glsl.js'
import { equirect_functions } from '@bake-tracer/shader/sampling/equirect_sampling_functions.glsl.js'
import { shape_sampling_functions } from '@bake-tracer/shader/sampling/shape_sampling_functions.glsl.js'
import { pcg_functions } from '@bake-tracer/shader/rand/pcg.glsl.js'
import { util_functions } from '@bake-tracer/shader/common/util_functions.glsl.js'
import { hasLaInteriors } from '../live/src/model/homes/laRebuildStyles'
import { HOMES } from '../live/src/model/homes'
import { buildHome } from '../live/src/builder/buildHome'
import { BAKED_FIXTURES, placeFurniture } from '../live/src/furniture/catalog'
import { makeGround, buildTerrain } from '../live/src/landscape/terrain'
import { MaterialLibrary } from '../live/src/engine/materials'
import { Atmosphere } from '../live/src/engine/sky'
import { readPhotoSky } from '../live/src/engine/photo'
import { LIGHTMAP_VERSION, IRRADIANCE_RANGE, lightmapFingerprint, lightmapReceivers, lightmapShellKey } from '../live/src/engine/lightmapFormat'

window.bakeLightmaps = async (ids, options) => {
  const homes = ids.length ? ids.map((id) => HOMES.find((home) => home.id === id)) : HOMES
  if (homes.some((home) => !home)) throw new Error('Unknown home ID')
  const renderer = new THREE.WebGLRenderer()
  renderer.toneMapping = THREE.NoToneMapping
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    throw new Error([gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].filter(Boolean).join('\n')
      || 'WebGL rejected a bake shader')
  }
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    throw new Error('Floating-point sky capture is required')
  }
  const skyScene = new THREE.Scene()
  const sky = new Atmosphere(renderer, skyScene, null, 64)
  const lib = new MaterialLibrary()
  lib.furn(true)
  await sky.ready
  try {
    for (const spec of homes) await bakeHome(renderer, sky, skyScene, lib, spec, options)
  } finally {
    sky.dispose()
    renderer.dispose()
  }
}

async function bakeHome(renderer, atmosphere, skyScene, lib, spec, { samples, density, cpu }) {
  console.log(`Building ${spec.id}`)
  lib.applyFinishes(spec.finishes)
  const shellOnly = hasLaInteriors(spec)
  const ground = makeGround(spec.site, shellOnly ? Object.values(spec.levels[0].corners) : undefined)
  const home = buildHome(spec, lib, ground, true)
  const fixtures = shellOnly ? new THREE.Group() : await placeFurniture(spec, lib, home, ground, { lightmaps: true, bakeOnly: true, configurableKitchen: true })
  const receivers = lightmapReceivers(spec, [...home.lightmapMeshes, ...fixtures.children.filter((mesh) => mesh.userData.lightmapLevel)])
  atmosphere.setSite(spec.site.sunAzimuth, spec.site.sunElevation)
  atmosphere.setHour(12)
  atmosphere.captureEnvironment()
  const scene = new THREE.Scene()
  const sky = readPhotoSky(renderer, atmosphere.reflection)
  scene.environment = sky
  scene.environmentIntensity = skyScene.environmentIntensity
  const terrain = buildTerrain(spec.site, ground, lib, [...home.footprint, ...(spec.platforms ?? []).map((p) => p.poly)], true, home.foundationContacts)
  const proxies = new Map()
  // Compact rendering batches the ground separately from this near terrain proxy.
  for (const root of [home.root, fixtures, terrain.mesh]) {
    root.updateMatrixWorld(true)
    root.traverse((source) => {
      if (!source.isMesh) return
      const original = source.material
      // Window apertures transmit the sky. Frames, reveals and roofs still occlude it.
      if (original === lib.m.glass || original === lib.m.glow || original.transparent) return
      let proxy = proxies.get(original)
      if (!proxy) {
        // Use diffuse mean albedos for long-distance transport to keep the bake stable and denoisable.
        const color = original.color?.clone() ?? new THREE.Color(0.5, 0.5, 0.5)
        if (original.map) color.multiplyScalar(0.65)
        if (source === terrain.mesh) color.setRGB(0.15, 0.18, 0.11)
        proxy = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide })
        proxies.set(original, proxy)
      }
      const mesh = new THREE.Mesh(source.geometry, proxy)
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(source.matrixWorld)
      scene.add(mesh)
    })
  }
  const tracer = createTracer(scene, atmosphere, cpu)
  try {
    const rows = [], images = [], levels = []
    for (const { id } of spec.levels) {
      const meshes = receivers.filter((mesh) => mesh.userData.lightmapLevel === id)
      if (!meshes.length) continue
      const originals = new Map(meshes.map((mesh) => [mesh.name, mesh]))
      if (originals.size !== meshes.length) throw new Error(`Duplicate mesh IDs on ${id}`)
      console.log(`Unwrapping ${spec.id}/${id}`)
      const atlas = await window.unwrapLightmap(meshes.map(({ name, geometry }) => ({
        id: name, positions: Array.from(geometry.attributes.position.array),
        normals: Array.from(geometry.attributes.normal.array), indices: Array.from(geometry.index.array),
      })), density)
      const { width, height } = atlas
      console.log(`${spec.id}/${id}: ${width}×${height}, ${meshes.length} meshes`)
      const webp = await bakeLevel(renderer, tracer, atlas, originals, samples, sky, atmosphere)
      images.push({ level: id, webp })
      levels.push({ id, meshes: atlas.meshes.map(({ id, remap, index }) => ({
        id, fingerprint: lightmapFingerprint(originals.get(id).geometry), vertices: remap.length, indices: index.length,
      })) })
      rows.push(...atlas.meshes)
    }
    await window.writeLightmaps(spec.id, {
      version: LIGHTMAP_VERSION, shell: lightmapShellKey(spec, BAKED_FIXTURES), levels,
      ...(shellOnly && { environmentBlend: 0.33 }),
      geometryBytes: rows.reduce((sum, row) => sum + row.remap.length * 8 + row.index.length * 4, 0),
    }, rows, images)
  } finally {
    tracer.dispose()
    home.dispose()
    terrain.dispose()
    fixtures.traverse((mesh) => mesh.geometry?.dispose())
    for (const proxy of proxies.values()) proxy.dispose()
    sky.dispose()
  }
}

function createTracer(scene, atmosphere, cpu) {
  // Use the same scene generator and BVH texture layout as photo mode.
  scene.updateMatrixWorld(true)
  const generator = new PathTracingSceneGenerator(scene)
  generator.attributes = ['position']
  const result = generator.generate()
  if (cpu) return { result, dispose: () => result.geometry.dispose() }
  const bvh = new MeshBVHUniformStruct()
  bvh.updateFrom(result.bvh)
  const materialIndex = new UIntVertexAttributeTexture()
  materialIndex.updateFrom(result.geometry.attributes.materialIndex)
  const albedos = new Float32Array(result.materials.length * 4)
  result.materials.forEach((material, i) => material.color.toArray(albedos, i * 4))
  const albedo = new THREE.DataTexture(albedos, result.materials.length, 1, THREE.RGBAFormat, THREE.FloatType)
  albedo.needsUpdate = true
  const hdr = new EquirectHdrInfoUniform()
  hdr.updateFrom(scene.environment)
  const material = new THREE.ShaderMaterial({
    name: 'Diffuse daylight transport',
    uniforms: {
      bvh: new THREE.Uniform(bvh),
      materialIndexAttribute: new THREE.Uniform(materialIndex),
      albedo: new THREE.Uniform(albedo),
      envMapInfo: new THREE.Uniform(hdr),
      environmentIntensity: new THREE.Uniform(scene.environmentIntensity),
      atlasPosition: new THREE.Uniform(null),
      atlasNormal: new THREE.Uniform(null),
      bakeSunDirection: new THREE.Uniform(atmosphere.sunDirection),
      bakeSunIrradiance: new THREE.Uniform(atmosphere.sunIrradiance),
      samples: new THREE.Uniform(1),
      tileOrigin: new THREE.Uniform(new THREE.Vector2()),
    },
    depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
    #include <common>
    #define RAY_OFFSET 1e-4
    precision highp isampler2D;
    precision highp usampler2D;
    ${BVHShaderGLSL.common_functions}
    ${BVHShaderGLSL.bvh_struct_definitions}
    ${BVHShaderGLSL.bvh_ray_functions}
    ${equirect_struct}
    uniform EquirectHdrInfo envMapInfo;
    ${util_functions}
    ${equirect_functions}
    ${shape_sampling_functions}
    ${pcg_functions}
    uniform BVH bvh;
    uniform usampler2D materialIndexAttribute;
    uniform float environmentIntensity;
    uniform int samples;
    uniform vec2 tileOrigin;
    uniform sampler2D atlasPosition, atlasNormal, albedo;
    uniform vec3 bakeSunDirection, bakeSunIrradiance;
    struct SurfaceHit { uvec4 faceIndices; vec3 faceNormal; vec3 barycoord; float side; float dist; };

    bool unoccluded(vec3 origin, vec3 direction) {
      SurfaceHit hit;
      return !bvhIntersectFirstHit(bvh, origin, direction, hit.faceIndices, hit.faceNormal, hit.barycoord, hit.side, hit.dist);
    }

    vec3 pathSample(vec3 origin, vec3 n) {
      vec3 irradiance = vec3(0.0), throughput = vec3(PI);
      for (int depth = 0; depth < 5; ++depth) {
        vec3 skyColor, skyDir;
        float skyPdf = sampleEquirectProbability(pcgRand2(), skyColor, skyDir);
        vec3 worldDir = skyDir;
        float pdf = max(0.0, dot(n, worldDir)) / PI;
        if (pdf > 0.0 && skyPdf > 0.0 && unoccluded(origin, worldDir)) {
          irradiance += throughput * skyColor * environmentIntensity * (pdf / skyPdf) * misHeuristic(skyPdf, pdf);
        }

        // The receiver's direct sunlight is rendered by the live shadow map.
        if (depth > 0) {
          float sunCosine = dot(n, bakeSunDirection);
          if (sunCosine > 0.0 && unoccluded(origin, bakeSunDirection)) {
            irradiance += throughput * bakeSunIrradiance * (sunCosine / PI);
          }
        }

        vec3 direction = sampleHemisphere(n, pcgRand2());
        SurfaceHit hit;
        if (!bvhIntersectFirstHit(bvh, origin, direction, hit.faceIndices, hit.faceNormal, hit.barycoord, hit.side, hit.dist)) {
          float hitSkyPdf = sampleEquirect(direction, skyColor);
          float weight = misHeuristic(max(0.0, dot(n, direction)) / PI, hitSkyPdf);
          irradiance += throughput * skyColor * environmentIntensity * weight;
          break;
        }
        uint materialIndex = uTexelFetch1D(materialIndexAttribute, hit.faceIndices.x).r;
        throughput *= texelFetch(albedo, ivec2(int(materialIndex), 0), 0).rgb;
        if (max(throughput.r, max(throughput.g, throughput.b)) < 0.01) break;
        origin = stepRayOrigin(origin, direction, hit.faceNormal, hit.dist);
        n = hit.faceNormal;
      }
      return clamp(irradiance, vec3(0.0), vec3(8.0));
    }

    void main() {
      vec2 atlasPixel = gl_FragCoord.xy + tileOrigin;
      ivec2 texel = ivec2(atlasPixel);
      if (any(greaterThanEqual(texel, textureSize(atlasPosition, 0)))) discard;
      vec4 point = texelFetch(atlasPosition, texel, 0);
      if (point.a == 0.0) discard;
      vec3 n = normalize(texelFetch(atlasNormal, texel, 0).xyz);
      vec3 origin = point.xyz + n * 0.005;
      vec3 irradiance = vec3(0.0);
      for (int sampleIndex = 0; sampleIndex < samples; ++sampleIndex) {
        rng_initialize(atlasPixel, sampleIndex + 1);
        irradiance += pathSample(origin, n);
      }
      vec3 encoded = sqrt(irradiance / (float(samples) * ${IRRADIANCE_RANGE.toFixed(1)}));
      gl_FragColor = vec4(encoded, 1.0);
    }
  `,
  })
  const quad = new FullScreenQuad(material)
  return {
    quad,
    dispose: () => {
      quad.dispose(); material.dispose(); bvh.dispose(); materialIndex.dispose(); albedo.dispose(); hdr.dispose()
      result.geometry.dispose()
    },
  }
}

function rasterizeAtlas(atlas, originals) {
  const { width, height } = atlas
  const xyz = new Float32Array(width * height * 4)
  const nrm = new Float32Array(xyz.length)
  const p = new THREE.Vector3(), n = new THREE.Vector3(), normalMatrix = new THREE.Matrix3()
  for (const { id, remap, index, uv } of atlas.meshes) {
    const mesh = originals.get(id)
    const geometry = mesh.geometry
    const positions = [], normals = []
    normalMatrix.getNormalMatrix(mesh.matrixWorld)
    for (const vertex of remap) {
      p.fromBufferAttribute(geometry.attributes.position, vertex).applyMatrix4(mesh.matrixWorld).toArray(positions, positions.length)
      n.fromBufferAttribute(geometry.attributes.normal, vertex).applyNormalMatrix(normalMatrix).toArray(normals, normals.length)
    }
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]]
      if (remap[a] !== geometry.index.getX(i) || remap[b] !== geometry.index.getX(i + 1) || remap[c] !== geometry.index.getX(i + 2)) {
        throw new Error(`xatlas changed face order for ${id}`)
      }
      const ax = uv[2 * a] * width, ay = uv[2 * a + 1] * height
      const bx = uv[2 * b] * width, by = uv[2 * b + 1] * height
      const cx = uv[2 * c] * width, cy = uv[2 * c + 1] * height
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (Math.abs(area) < 1e-8) continue
      const loX = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), hiX = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))
      const loY = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), hiY = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
      for (let y = loY; y <= hiY; y++) for (let x = loX; x <= hiX; x++) {
        const dx = x + 0.5 - ax, dy = y + 0.5 - ay
        const v = (dx * (cy - ay) - dy * (cx - ax)) / area
        const w = ((bx - ax) * dy - (by - ay) * dx) / area
        const u = 1 - v - w
        if (Math.min(u, v, w) < -1e-6) continue
        const offset = 4 * (y * width + x)
        for (let axis = 0; axis < 3; axis++) {
          xyz[offset + axis] = u * positions[3 * a + axis] + v * positions[3 * b + axis] + w * positions[3 * c + axis]
          nrm[offset + axis] = u * normals[3 * a + axis] + v * normals[3 * b + axis] + w * normals[3 * c + axis]
        }
        xyz[offset + 3] = 1
      }
    }
  }
  return { xyz, nrm }
}

async function bakeLevel(renderer, tracer, atlas, originals, samples, sky, atmosphere) {
  const { width, height } = atlas
  if (Math.max(width, height) > renderer.capabilities.maxTextureSize) throw new Error('Atlas exceeds the GPU texture limit')
  const { xyz, nrm } = rasterizeAtlas(atlas, originals)
  const coverage = xyz.reduce((sum, value, i) => sum + (i % 4 === 3 ? value : 0), 0) / (width * height)
  if (coverage < 0.08 || coverage > 0.98) throw new Error(`Unexpected UV coverage ${coverage}`)
  if (tracer.result) {
    const light = await traceOnCPU(tracer.result, sky, atmosphere, xyz, nrm, samples, width)
    return finishLevel(width, height, xyz, nrm, light)
  }
  const { quad } = tracer
  const texture = (data) => {
    const result = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType)
    result.needsUpdate = true
    return result
  }
  const positions = texture(xyz), normals = texture(nrm)
  // Keep readback buffers small on software WebGL implementations.
  const tileSize = 128
  const target = new THREE.WebGLRenderTarget(tileSize, tileSize, { depthBuffer: false })
  const { uniforms } = quad.material
  try {
    uniforms.atlasPosition.value = positions
    uniforms.atlasNormal.value = normals
    uniforms.samples.value = samples
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    const encoded = new Uint8Array(xyz.length)
    const tile = new Uint8Array(tileSize * tileSize * 4)
    const gl = renderer.getContext()
    for (let y = 0; y < height; y += tileSize) {
      const rows = Math.min(tileSize, height - y)
      for (let x = 0; x < width; x += tileSize) {
        const columns = Math.min(tileSize, width - x)
        uniforms.tileOrigin.value.set(x, y)
        quad.render(renderer)
        await renderer.readRenderTargetPixelsAsync(target, 0, 0, columns, rows, tile)
        for (let row = 0; row < rows; row++) {
          encoded.set(tile.subarray(row * columns * 4, (row + 1) * columns * 4), 4 * ((y + row) * width + x))
        }
      }
      if (gl.isContextLost()) throw new Error('WebGL context lost during the bake')
      console.log(`  Traced ${Math.floor(100 * Math.min(height, y + rows) / height)}% of the atlas`)
    }
    const light = Float32Array.from(encoded, (channel) => (channel / 255) ** 2 * IRRADIANCE_RANGE)
    return finishLevel(width, height, xyz, nrm, light)
  } finally {
    renderer.setRenderTarget(null)
    target.dispose()
    positions.dispose()
    normals.dispose()
  }
}

function finishLevel(width, height, xyz, normal, light) {
  if (!light.some((value, i) => i % 4 !== 3 && value > 0 && Number.isFinite(value))) {
    throw new Error('Path tracer returned an empty atlas')
  }
  console.log('  Denoising and encoding WebP')
  // Guided à trous filter. Geometry guides keep shadow detail and prevent filtering between charts.
  for (const step of [1, 2, 4, 8]) {
    const filtered = new Float32Array(light)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (!xyz[i + 3]) continue
      let r = 0, g = 0, b = 0, sum = 0
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const sx = x + dx * step, sy = y + dy * step
        if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue
        const j = (sy * width + sx) * 4
        if (!xyz[j + 3]) continue
        const alignment = normal[i] * normal[j] + normal[i + 1] * normal[j + 1] + normal[i + 2] * normal[j + 2]
        if (alignment < 0.9) continue
        const distance = (xyz[i] - xyz[j]) ** 2 + (xyz[i + 1] - xyz[j + 1]) ** 2 + (xyz[i + 2] - xyz[j + 2]) ** 2
        const lumDifference = Math.abs(light[i + 1] - light[j + 1])
        const weight = Math.exp(-0.55 * (dx * dx + dy * dy) - distance / (0.21 * step) ** 2
          - lumDifference / (0.31 + Math.max(light[i + 1], light[j + 1]) * 0.35))
        r += light[j] * weight; g += light[j + 1] * weight; b += light[j + 2] * weight; sum += weight
      }
      filtered[i] = r / sum; filtered[i + 1] = g / sum; filtered[i + 2] = b / sum
    }
    light = filtered
  }
  // Grow the nearest valid texel into the chart gutters before WebP's chroma subsampling.
  let valid = new Uint8Array(width * height)
  for (let i = 0; i < valid.length; i++) valid[i] = xyz[4 * i + 3] > 0 ? 1 : 0
  for (let pass = 0; pass < 5; pass++) {
    const next = new Uint8Array(valid)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (valid[i]) continue
      const nearest = (x > 0 && valid[i - 1]) ? i - 1 : (x + 1 < width && valid[i + 1]) ? i + 1
        : (y > 0 && valid[i - width]) ? i - width : (y + 1 < height && valid[i + width]) ? i + width : -1
      if (nearest === -1) continue
      for (let channel = 0; channel < 3; channel++) light[4 * i + channel] = light[4 * nearest + channel]
      next[i] = 1
    }
    valid = next
  }
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const image = context.createImageData(width, height)
  const sRGB = (x) => x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const src = (y * width + x) * 4, dst = ((height - 1 - y) * width + x) * 4
    for (let c = 0; c < 3; c++) image.data[dst + c] = 255 * sRGB(light[src + c] / IRRADIANCE_RANGE)
    image.data[dst + 3] = 255
  }
  context.putImageData(image, 0, 0)
  const uri = canvas.toDataURL('image/webp', 0.93)
  if (!uri.startsWith('data:image/webp;base64,')) throw new Error('Chromium failed to encode WebP')
  return uri.split(',')[1]
}
