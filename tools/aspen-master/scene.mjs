import * as THREE from 'three'
import { buildHome } from '../../live/src/builder/buildHome'
import { mulberry } from '../../live/src/builder/geo'
import { MaterialLibrary, SceneTextures, setAssetBase } from '../../live/src/engine/materials'
import { placeFurniture } from '../../live/src/furniture/catalog'
import { buildVegetation } from '../../live/src/landscape/vegetation'
import { instanceScrub } from '../../live/src/landscape/scrub'
import { aspen } from '../../live/src/model/homes/aspen'
import { ORBIT_CENTER, ORBIT_RADIUS } from './camera.mjs'
import { buildSite, loadDem } from './site.mjs'

const sunAzimuth = THREE.MathUtils.degToRad(-36)
const sunElevation = THREE.MathUtils.degToRad(10)
const sunDirection = new THREE.Vector3(
  Math.sin(sunAzimuth) * Math.cos(sunElevation),
  Math.sin(sunElevation),
  Math.cos(sunAzimuth) * Math.cos(sunElevation),
)
const seed = 42173

function lightScene(scene, renderer) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(9600, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { sunDirection: { value: sunDirection } },
      vertexShader: `
        varying vec3 skyDirection;
        void main() {
          skyDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 skyDirection;
        uniform vec3 sunDirection;
        void main() {
          vec3 ray = normalize(skyDirection);
          float gradient = pow(max(0.0, ray.y), 0.43);
          float warmth = pow(max(0.0, dot(ray, sunDirection)), 5.0);
          vec3 horizon = mix(vec3(0.40, 0.59, 0.79), vec3(1.16, 0.65, 0.40), warmth * 0.60);
          vec3 color = mix(horizon, vec3(0.085, 0.25, 0.56), gradient);
          float solarDisk = smoothstep(0.99996, 0.999985, dot(ray, sunDirection));
          gl_FragColor = vec4(color + solarDisk * vec3(3.0, 1.95, 0.90), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  )
  sky.name = 'clear golden-hour sky'
  sky.renderOrder = -100
  sky.frustumCulled = false
  scene.add(sky)

  const reflection = new THREE.WebGLCubeRenderTarget(128, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  })
  new THREE.CubeCamera(1, 12500, reflection).update(renderer, scene)
  scene.environment = reflection.texture
  scene.environmentIntensity = 0.58

  const sun = new THREE.DirectionalLight('#ffd4a3', 2.65)
  sun.position.copy(sunDirection).multiplyScalar(95)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 24, bottom: -24, near: 22, far: 180 })
  sun.shadow.bias = -0.00025
  sun.shadow.normalBias = 0.045
  sun.shadow.radius = 2.2
  scene.add(sun, new THREE.HemisphereLight('#e1edff', '#d3b898', 1.55))
  return { sky, sun, reflection }
}

function awayFromOrbit(x, z, clearance) {
  return Math.abs(Math.hypot(x - ORBIT_CENTER[0], z - ORBIT_CENTER[2]) - ORBIT_RADIUS) >= clearance
}

async function plantSite(spec, site, clear) {
  const vegetation = await buildVegetation({
    ...spec.site,
    ocean: false,
    forest: undefined,
    trees: spec.site.trees
      .filter(({ x, z }) => awayFromOrbit(x, z, 6) && site.ground(x, z) > -4)
      .map((tree) => ({ ...tree, scale: tree.scale * 0.72 })),
    paths: site.paths,
    beds: spec.site.beds.map((bed) => ({ ...bed, density: bed.density * 0.72, rocks: 0 })),
    rocks: [],
  }, {
    ground: site.ground,
    clear,
    forestScale: 0.75,
    foliageMSAA: true,
    grassCount: 0,
    lawnAt: () => false,
    rng: seed,
  })

  const random = mulberry(seed + 1)
  const clumps = []
  for (let i = 0; i < 2250; i++) {
    const x = (random() - 0.5) * 210
    const z = 28 - random() * 144
    const scale = 0.18 + random() ** 1.7 * 0.73
    if (!awayFromOrbit(x, z, 3) || Math.abs(z + 25) < 5 || site.ground(x, z) < -6) continue
    if (Math.abs(x) < 28 && z > -34 && z < 21) continue
    const patch = 0.55 + 0.32 * Math.sin(x * 0.18 + z * 0.24) * Math.cos(z * 0.27)
    if (random() > patch) continue
    clumps.push({ x, y: site.ground(x, z) - 0.07, z, scale, rot: random() * 2 * Math.PI })
  }
  // Low sagebrush on the downhill shoulder behind the lower terrace edge.
  for (let i = 0; i < 105; i++) {
    const x = (random() - 0.5) * 45
    const z = 19 + random() * 13
    if (!awayFromOrbit(x, z, 2.4) || site.ground(x, z) < -7) continue
    if (z < 27 && Math.abs(x) < 9) continue
    clumps.push({ x, y: site.ground(x, z) - 0.06, z, scale: 0.18 + random() * 0.39, rot: random() * 2 * Math.PI })
  }
  vegetation.add(instanceScrub(clumps, true, random))
  vegetation.traverse((object) => { object.frustumCulled = false })
  return vegetation
}

export async function buildScene(renderer, t = 0) {
  setAssetBase('/assets/')
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.transmissionResolutionScale = 0.5

  const scene = new THREE.Scene()
  scene.name = 'Aspen master'
  const lighting = lightScene(scene, renderer)
  const lib = new MaterialLibrary()
  const spec = { ...aspen, finishes: { ...aspen.finishes, interior: 'design-palisades-coastal' } }
  lib.applyFinishes(spec.finishes)
  lib.m.glass.setValues({
    color: '#b4cad1', roughness: 0.16, transmission: 0, opacity: 0.21,
    transparent: true, depthWrite: false, forceSinglePass: true, envMapIntensity: 1.4,
  })
  const site = buildSite(spec, lib, await loadDem())
  const home = buildHome(spec, lib, site.ground)
  const clear = [...spec.site.noGrass, ...home.footprint, ...spec.platforms.map(({ poly }) => poly)]
  const [furniture, vegetation] = await Promise.all([
    placeFurniture(spec, lib, home, site.ground, { tier: 'medium' }),
    plantSite(spec, site, clear),
  ])
  scene.add(site.terrain, site.oceanMesh, home.root, furniture, vegetation)
  site.ocean.setReflection(lighting.reflection.texture, null)
  site.ocean.uniforms.sunDirection.value.copy(sunDirection)
  site.ocean.uniforms.sunIrradiance.value.set('#ffd5a3').multiplyScalar(1.5)

  const textures = new SceneTextures('', new AbortController().signal)
  await textures.prepare(scene)
  renderer.shadowMap.needsUpdate = true

  // Keep the sea surface fixed for the orbit. The stage that adds animation can
  // use seconds directly here, including when rendering frames out of order.
  function setTime(seconds) {
    scene.userData.time = seconds
  }
  setTime(t)
  return { scene, spec, home, furniture, vegetation, ...site, ...lighting, setTime }
}
