import * as THREE from 'three'
import { mulberry, pointInPoly } from '../builder/geo'
import type { V2, ViewSpec } from '../model/spec'
import { STREET_END, STREET_HALF_WIDTH, type Coast } from './coastalSite'
import { assetTexture, setTextureDependencies } from '../engine/materials'
import type { GroundFn } from './terrain'
import type { TerrainImagery } from './terrainImagery'

export function roadAsphalt(curbed = false): THREE.MeshStandardMaterial {
  const asphalt = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.98, side: THREE.DoubleSide,
    map: assetTexture('tex/sandy_gravel/color.webp', true, 1.3),
    alphaTest: 0.38, alphaToCoverage: true,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  })
  if (curbed) {
    asphalt.alphaTest = 0
    asphalt.alphaToCoverage = false
    asphalt.customProgramCacheKey = () => 'curbed-asphalt'
    asphalt.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        float aggregate = texture2D(map, vMapUv * 1.7).r;
        float grain = texture2D(map, vMapUv * 5.4).r;
        diffuseColor.rgb *= 0.58 + aggregate * 0.57 + grain * 0.42;
      `)
    }
    return asphalt
  }
  asphalt.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float roadEdge;\nvarying float vRoadEdge;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadEdge = roadEdge;')
    shader.fragmentShader = 'varying float vRoadEdge;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        float aggregate = texture2D(map, vMapUv).r;
        float verge = smoothstep(0.77, 1.0, abs(vRoadEdge) + (aggregate - 0.4) * 0.16);
        diffuseColor.rgb *= (0.67 + aggregate * 0.57) * mix(vec3(1.0), vec3(1.40, 1.25, 1.04), verge);
        diffuseColor.a *= 1.0 - verge;
      `)
  }
  return asphalt
}

export function buildNeighbours(coast: Coast, ground: GroundFn, views: readonly ViewSpec[], roadMesh: boolean,
  daylight: THREE.Uniform<number>, parcel: readonly V2[][], windowDetail?: THREE.Uniform<number>, backdrop?: GroundFn, imagery?: TerrainImagery, sea = -Infinity) {
  const group = new THREE.Group()
  group.name = 'hillside neighbourhood'
  const rnd = mulberry(Math.round(coast.phase * 7413))
  const box = new THREE.BoxGeometry()
  const stucco = new THREE.MeshStandardMaterial({ roughness: 0.94 })
  const plaster = assetTexture('tex/stucco_exterior/color.webp')
  setTextureDependencies(stucco, [plaster])
  stucco.customProgramCacheKey = () => `neighbour-stucco|${roadMesh}|${!!windowDetail}`
  stucco.onBeforeCompile = (shader) => {
    shader.uniforms.uNeighbourDay = daylight
    shader.uniforms.uNeighbourPlaster = { value: plaster }
    shader.uniforms.uNeighbourWindowDetail = windowDetail ?? { value: 0 }
    shader.vertexShader = `
      attribute vec3 facade;
      varying vec3 vWall, vWallNormal, vFacade;
      varying vec2 vWallMeters;
    ` + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWall = position;
        vWallNormal = normal;
        vFacade = facade;
        vWallMeters = vec2(abs(normal.x) > 0.5 ? position.z * length(instanceMatrix[2].xyz)
          : position.x * length(instanceMatrix[0].xyz), position.y * length(instanceMatrix[1].xyz));`)
    shader.fragmentShader = `
      uniform float uNeighbourDay;
      uniform float uNeighbourWindowDetail;
      uniform sampler2D uNeighbourPlaster;
      varying vec3 vWall, vWallNormal, vFacade;
      varying vec2 vWallMeters;
      float windowPanel(vec2 p, vec2 halfSize, vec2 aa) {
        vec2 edge = 1.0 - smoothstep(halfSize - aa, halfSize + aa, abs(p));
        return edge.x * edge.y;
      }
      float facadeHash(vec2 p) {
        return fract(sin(dot(p, vec2(97.41, 63.17))) * 4321.18);
      }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float x = abs(vWallNormal.x) > 0.5 ? vWall.z : vWall.x;
        float wallSide = 1.0 - abs(vWallNormal.y);
        float bays = 2.0 + step(0.42, vFacade.x) + step(0.82, vFacade.x);
        float bayCoord = (x + 0.5) * bays;
        float center = vFacade.y > 0.5 && vWall.y < 0.10 ? -0.04 : 0.23;
        vec2 local = vec2(fract(bayCoord) - 0.5, vWall.y - center);
        vec2 aa = clamp(fwidth(vec2(bayCoord, vWall.y)), vec2(0.004), vec2(0.14));
        float baySeed = facadeHash(vec2(floor(bayCoord) + vFacade.x * 81.6, center * 7.7 + vWallNormal.z));
        vec2 paneSize = vec2(0.22 + 0.16 * baySeed, 0.075 + vFacade.y * 0.037);
        float activeBay = step(0.16, baySeed) * wallSide * (1.0 - vFacade.z);
        float window = windowPanel(local, paneSize, aa) * activeBay;
        float trim = windowPanel(local, paneSize + vec2(0.049, 0.016), aa) * activeBay;
        float gDoor = windowPanel(vec2(x, vWall.y + 0.04), vec2(0.37, 0.31), aa)
          * vFacade.z * step(0.5, abs(vWallNormal.z));
        float panel = (0.78 + 0.12 * smoothstep(0.08, 0.25, fract(vWall.y * 8.0)));
        vec3 plaster = texture2D(uNeighbourPlaster, vWallMeters * 0.38 + vFacade.x).rgb;
        diffuseColor.rgb *= (0.72 + 0.33 * plaster) * mix(0.59, 1.0, smoothstep(-0.5, -0.18, vWall.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.30, 0.25), gDoor * panel);
        vec3 frame = mix(vec3(0.065, 0.061, 0.051), vec3(0.51, 0.48, 0.40), step(0.56, vFacade.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, frame, trim);
        vec3 glass = mix(vec3(0.03, 0.047, 0.054), vec3(0.13, 0.16, 0.17), baySeed * baySeed);
        diffuseColor.rgb = mix(diffuseColor.rgb, glass, window);
        ${roadMesh ? '' : `
        float parapet = max(step(0.5, vWallNormal.y), smoothstep(0.440, 0.485, vWall.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.36, 0.36, 0.34),
          parapet * (1.0 - uNeighbourWindowDetail));`}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.11, window);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float warm = step(0.66, baySeed) * (1.0 - uNeighbourDay) * window;
        totalEmissiveRadiance += vec3(0.23, 0.105, 0.028) * warm;`)
  }
  const roof = new THREE.BoxGeometry(1, 1, 1, 2, 1, 1)
  const roofVertices = roof.getAttribute('position')
  for (let i = 0; i < roofVertices.count; i++) {
    if (roofVertices.getY(i) > 0) roofVertices.setY(i, 0.5 + 2.0 * (1 - 2 * Math.abs(roofVertices.getX(i))))
  }
  roof.computeVertexNormals()
  const tile = new THREE.MeshStandardMaterial({ roughness: 0.88 })
  const asphalt = roadAsphalt()
  const roadPositions: number[] = [], roadColors: number[] = [], roadUV: number[] = [], roadIndices: number[] = [], roadEdges: number[] = []
  const addStrip = (centres: V2[], halfWidth: number, tint: string, lift: number) => {
    if (!roadMesh) return
    const colour = new THREE.Color(tint)
    for (let i = 0; i < centres.length; i++) {
      const [x, z] = centres[i]
      const a = centres[Math.max(0, i - 1)], b = centres[Math.min(centres.length - 1, i + 1)]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len
      const row = roadPositions.length / 3
      const width = (halfWidth + 0.29) * (i === 0 || i === centres.length - 1 ? 0.73 : 1)
      for (const k of [-1, 0, 1]) {
        const px = x + k * width * nx, pz = z + k * width * nz
        const edge = k === 0 ? 1 : 0.79
        roadPositions.push(px, ground(px, pz) + lift, pz)
        roadUV.push(px, -pz)
        roadEdges.push(k)
        roadColors.push(colour.r * edge, colour.g * edge, colour.b * edge)
      }
      if (i) for (let k = 0; k < 2; k++) {
        const a = row + k, b = a - 3
        roadIndices.push(b, a, b + 1, b + 1, a, a + 1)
      }
    }
  }

  const homes: { x: number; z: number; y: number; w: number; d: number; h: number; yaw: number; garage: boolean; surveyed?: boolean }[] = []
  addStrip(Array.from({ length: 219 }, (_, i) => {
    const u = (i / 218 * 2 - 1) * STREET_END
    return coast.point(u, coast.street(u))
  }), STREET_HALF_WIDTH, '#777574', 0.13)
  for (const side of [-1, 1]) {
    for (const row of [-1, 1]) {
      let distance = (row > 0 ? 35 : 13) + rnd() * 5
      for (let i = 0; i < 8 && distance < STREET_END - 10; i++) {
        const u = side * distance, v = coast.street(u) + row * (11 + rnd() * 4)
        distance += 15.5 + rnd() * 7
        const [x, z] = coast.point(u, v)
        if (views.some(({ pos, mode, id }) => mode === 'orbit' && id !== 'aerial' &&
          Math.hypot(x - pos[0], z - pos[2]) < 15)) continue
        const w = 7.2 + rnd() * 4.7, d = 6.4 + rnd() * 3.7
        const h = rnd() < 0.29 ? 5.2 + rnd() * 0.9 : 2.85 + rnd() * 1.1
        const corners = [-1, 1].flatMap((dx) => [-1, 1].map((dz) => coast.point(u + dx * w * 0.57, v + dz * d * 0.57)))
        if (corners.some(([x, z]) => parcel.some((poly) => pointInPoly(x, z, poly)))) continue
        const heights = corners.map(([x, z]) => ground(x, z))
        if (Math.max(...heights) - Math.min(...heights) > 2.15) continue
        const yaw = coast.angle - Math.atan((coast.street(u + 3) - coast.street(u - 3)) / 6) + (rnd() - 0.5) * 0.16
        homes.push({ x, z, y: ground(x, z), w, d, h, yaw, garage: false })
        const garageU = u - side * w * 0.32
        const garageV = v - row * (d * 0.44 + 0.9)
        const [gx, gz] = coast.point(garageU, garageV)
        homes.push({ x: gx, z: gz, y: ground(gx, gz), w: w * 0.43, d: 3.7, h: 2.6, yaw, garage: true })
        const pavement = coast.street(garageU) + row * (STREET_HALF_WIDTH - 0.45)
        addStrip(Array.from({ length: 10 }, (_, i) =>
          coast.point(garageU, THREE.MathUtils.lerp(garageV - row, pavement, i / 9))), w * 0.20, '#a69b8e', 0.045)
      }
    }
  }
  if (imagery) {
    const used = new Set<(typeof imagery.masses)[number]>()
    for (const home of homes) {
      if (home.garage) continue
      let distance = 11 ** 2
      let match: (typeof imagery.masses)[number] | undefined
      for (const mass of imagery.masses) {
        const d = (mass.x - home.x) ** 2 + (mass.z - home.z) ** 2
        if (d >= distance || used.has(mass)) continue
        distance = d
        match = mass
      }
      if (!match) continue
      used.add(match)
      home.h = match.height
      home.surveyed = true
    }
  }
  if (backdrop) {
    // A few houses on the lower ridges reuse the existing neighborhood instances.
    // Keep the authored road and foreground row on their existing grade.
    const random = mulberry(Math.round(coast.phase * 27217))
    const fallback = []
    for (const [across, inland] of [[-350, -217], [312, -242], [558, -390]]) {
      for (let i = -2; i <= 2; i++) {
        const [x, z] = coast.point(across + i * 22, inland + (random() - 0.5) * 24)
        const y = backdrop(x, z)
        const dx = backdrop(x + 6, z) - backdrop(x - 6, z)
        const dz = backdrop(x, z + 6) - backdrop(x, z - 6)
        if (Math.hypot(dx, dz) > 2.6) continue
        const yaw = Math.atan2(dz, dx)
        fallback.push({ x, y, z, yaw, w: 7 + random() * 3, d: 6 + random() * 2, h: 3.1 + random(), garage: false })
      }
    }
    const measured = imagery?.masses.flatMap(({ x, z, yaw, height, width, depth }) => {
      const distance = Math.hypot(x, z)
      if (distance < 205 || distance > 680 || coast.along(x, z) > coast.shore(coast.across(x, z)) - 38) return []
      const y = backdrop(x, z)
      const dx = backdrop(x + 6, z) - backdrop(x - 6, z)
      const dz = backdrop(x, z + 6) - backdrop(x, z - 6)
      if (y < sea + 8 || Math.hypot(dx, dz) > 2.6) return []
      return [{ x, y, z, yaw, w: width, d: depth, h: height, garage: false, surveyed: true }]
    }) ?? []
    homes.push(...(measured.length ? measured.slice(0, fallback.length) : fallback))
  }
  const facade = new Float32Array(homes.length * 3)
  box.setAttribute('facade', new THREE.InstancedBufferAttribute(facade, 3))
  const walls = new THREE.InstancedMesh(box, stucco, homes.length)
  const roofs = new THREE.InstancedMesh(roof, tile, homes.length)
  walls.name = 'neighbour stucco'
  roofs.name = 'neighbour roofs'
  const wallColours = ['#dfd5c5', '#b9aa91', '#e5ddd1', '#a79884', '#b7b4a7', '#d2c0ab']
  const roofColours = ['#514d49', '#565450', '#686361', '#855e4c', '#43484a']
  const matrix = new THREE.Matrix4(), pos = new THREE.Vector3(), scale = new THREE.Vector3()
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color()
  let wallTone = wallColours[0], roofTone = roofColours[0]
  homes.forEach(({ x, y, z, w, d, h, yaw, garage, surveyed }, i) => {
    q.setFromAxisAngle(up, yaw)
    const skirt = garage ? 0.45 : 0.95
    const pitch = garage ? 0.09 : 0.08 + rnd() ** 2 * 0.50
    const wallHeight = surveyed ? Math.max(2, h - 1.5 * pitch) : h
    walls.setMatrixAt(i, matrix.compose(pos.set(x, y + wallHeight * 0.5 - skirt * 0.5, z), q, scale.set(w, wallHeight + skirt, d)))
    const overhang = garage ? 0.49 : 0.86
    roofs.setMatrixAt(i, matrix.compose(pos.set(x, y + wallHeight + 0.02, z), q, scale.set(w + overhang, pitch, d + overhang)))
    if (!garage) {
      wallTone = wallColours[Math.floor(rnd() * wallColours.length)]
      roofTone = roofColours[Math.floor(rnd() * roofColours.length)]
    }
    walls.setColorAt(i, color.set(wallTone))
    roofs.setColorAt(i, color.set(roofTone))
    facade.set([rnd(), Number(h > 4.9), Number(garage)], i * 3)
  })
  const roads = new THREE.BufferGeometry()
  roads.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3))
  roads.setAttribute('color', new THREE.Float32BufferAttribute(roadColors, 3))
  roads.setAttribute('uv', new THREE.Float32BufferAttribute(roadUV, 2))
  roads.setAttribute('roadEdge', new THREE.Float32BufferAttribute(roadEdges, 1))
  roads.setIndex(roadIndices)
  roads.computeVertexNormals()
  const street = new THREE.Mesh(roads, asphalt)
  street.name = 'neighbourhood street'
  group.add(walls)
  if (roadMesh) group.add(roofs, street)
  else if (windowDetail) {
    roofs.visible = false
    group.add(roofs)
  }

  return { group, setWindowDetail: (active: boolean) => {
    if (!windowDetail) return
    if (!roadMesh) roofs.visible = active
    windowDetail.value = Number(active)
  }, dispose: () => {
    walls.dispose()
    roofs.dispose()
    box.dispose()
    roof.dispose()
    if (!roadMesh) roads.dispose()
    stucco.dispose()
    tile.dispose()
    asphalt.dispose()
  } }
}
