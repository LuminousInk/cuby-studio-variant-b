import * as THREE from 'three'
import { mulberry } from '../builder/geo'
import type { V2, ViewSpec } from '../model/spec'
import type { Coast } from './coastalSite'
import type { GroundFn } from './terrain'

export function buildNeighbours(coast: Coast, ground: GroundFn, views: readonly ViewSpec[], roadMesh: boolean) {
  const group = new THREE.Group()
  group.name = 'hillside neighbourhood'
  const rnd = mulberry(Math.round(coast.phase * 7413))
  const box = new THREE.BoxGeometry()
  const stucco = new THREE.MeshStandardMaterial({ roughness: 0.94 })
  stucco.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vWall;\nvarying vec3 vWallNormal;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWall = position; vWallNormal = normal;')
    shader.fragmentShader = 'varying vec3 vWall;\nvarying vec3 vWallNormal;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float x = abs(vWallNormal.x) > 0.5 ? vWall.z : vWall.x;
        float bay = abs(fract((x + 0.5) * 3.0) - 0.5);
        float aa = max(0.005, fwidth(x));
        float panel = (1.0 - smoothstep(0.28 - aa, 0.28 + aa, bay))
          * smoothstep(-0.07 - aa, -0.07 + aa, vWall.y) * (1.0 - smoothstep(0.28 - aa, 0.28 + aa, vWall.y));
        float window = panel * (1.0 - abs(vWallNormal.y));
        diffuseColor.rgb *= mix(0.66, 1.0, smoothstep(-0.5, -0.12, vWall.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.054, 0.063, 0.066), window * 0.80);`)
  }
  const roof = new THREE.BoxGeometry(1, 1, 1, 2, 1, 1)
  const roofVertices = roof.getAttribute('position')
  for (let i = 0; i < roofVertices.count; i++) {
    if (roofVertices.getY(i) > 0) roofVertices.setY(i, 0.5 + 2.0 * (1 - 2 * Math.abs(roofVertices.getX(i))))
  }
  roof.computeVertexNormals()
  const tile = new THREE.MeshStandardMaterial({ roughness: 0.88 })
  const asphalt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98, side: THREE.DoubleSide })
  const roadPositions: number[] = [], roadColors: number[] = [], roadIndices: number[] = []
  const addStrip = (centres: V2[], halfWidth: number, tint: string) => {
    if (!roadMesh) return
    const colour = new THREE.Color(tint)
    for (let i = 0; i < centres.length; i++) {
      const [x, z] = centres[i]
      const a = centres[Math.max(0, i - 1)], b = centres[Math.min(centres.length - 1, i + 1)]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len
      const row = roadPositions.length / 3
      const width = halfWidth * (i === 0 || i === centres.length - 1 ? 0.73 : 1)
      for (const k of [-1, 0, 1]) {
        const px = x + k * width * nx, pz = z + k * width * nz
        const edge = k === 0 ? 1 : 0.79
        roadPositions.push(px, ground(px, pz) + 0.07, pz)
        roadColors.push(colour.r * edge, colour.g * edge, colour.b * edge)
      }
      if (i) for (let k = 0; k < 2; k++) {
        const a = row + k, b = a - 3
        roadIndices.push(b, a, b + 1, b + 1, a, a + 1)
      }
    }
  }

  const homes: { x: number; z: number; y: number; w: number; d: number; h: number; yaw: number }[] = []
  for (const side of [-1, 1]) {
    addStrip(Array.from({ length: 89 }, (_, i) => {
      const u = side * (37 + i * 1.7)
      return coast.point(u, coast.street(u))
    }), 3.25, '#767475')
    for (const row of [-1, 1]) {
      let distance = 42 + rnd() * 7
      for (let i = 0; i < 7 && distance < 178; i++) {
        const u = side * distance, v = coast.street(u) + row * (10 + rnd() * 6.5)
        distance += 13.5 + rnd() * 10
        const [x, z] = coast.point(u, v)
        if (views.some(({ pos, target, mode }) => mode === 'orbit' && [1, 1.35].some((pullback) =>
          Math.hypot(x - target[0] - (pos[0] - target[0]) * pullback, z - target[2] - (pos[2] - target[2]) * pullback) < 31))) continue
        const w = 7.2 + rnd() * 5.5, d = 6.8 + rnd() * 4.8
        const h = rnd() < 0.27 ? 5.4 + rnd() * 1.2 : 2.9 + rnd() * 1.3
        const heights = [-1, 1].flatMap((dx) => [-1, 1].map((dz) => ground(...coast.point(u + dx * w * 0.5, v + dz * d * 0.5))))
        if (Math.max(...heights) - Math.min(...heights) > 2.8) continue
        const yaw = coast.angle - Math.atan((coast.street(u + 3) - coast.street(u - 3)) / 6) + (rnd() - 0.5) * 0.12
        homes.push({ x, z, y: ground(x, z), w, d, h, yaw })
        const [driveX, driveZ] = coast.point(u + w * 0.29, v)
        const road = coast.street(u + w * 0.29) + row * 2.5
        addStrip(Array.from({ length: 12 }, (_, i) => {
          const t = i / 11
          const end = coast.point(u + w * 0.29, road)
          return [THREE.MathUtils.lerp(driveX, end[0], t), THREE.MathUtils.lerp(driveZ, end[1], t)]
        }), 1.25, '#aaa193')
      }
    }
  }

  const walls = new THREE.InstancedMesh(box, stucco, homes.length)
  const roofs = new THREE.InstancedMesh(roof, tile, homes.length)
  walls.name = 'neighbour stucco'
  roofs.name = 'neighbour roofs'
  const wallColours = ['#d6c9b7', '#b9aa91', '#e1d9cf', '#ac9c84', '#b7b4a7']
  const roofColours = ['#514d49', '#565450', '#686361', '#855e4c', '#43484a']
  const matrix = new THREE.Matrix4(), pos = new THREE.Vector3(), scale = new THREE.Vector3()
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color()
  homes.forEach(({ x, y, z, w, d, h, yaw }, i) => {
    q.setFromAxisAngle(up, yaw)
    // Carry the walls into the uphill side of the terrace.
    walls.setMatrixAt(i, matrix.compose(pos.set(x, y + h * 0.5 - 0.8, z), q, scale.set(w, h + 1.6, d)))
    roofs.setMatrixAt(i, matrix.compose(pos.set(x, y + h, z), q, scale.set(w + 0.72, i % 5 === 0 ? 0.45 : 0.17 + rnd() * 0.24, d + 0.72)))
    walls.setColorAt(i, color.set(wallColours[Math.floor(rnd() * wallColours.length)]))
    roofs.setColorAt(i, color.set(roofColours[Math.floor(rnd() * roofColours.length)]))
  })
  const roads = new THREE.BufferGeometry()
  roads.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3))
  roads.setAttribute('color', new THREE.Float32BufferAttribute(roadColors, 3))
  roads.setIndex(roadIndices)
  roads.computeVertexNormals()
  const street = new THREE.Mesh(roads, asphalt)
  street.name = 'neighbourhood street'
  group.add(walls, roofs)
  if (roadMesh) group.add(street)

  return { group, dispose: () => {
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
