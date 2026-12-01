import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { setAssetBase } from '../live/src/engine/materials'
import { loadModel } from '../live/src/engine/models'

interface Tile { key: string; label: string; front?: '+z' | '-z' }

const manifest: { title: string; rows: Tile[]; rear: boolean } = await fetch('/studio-data').then((response) => response.json())
const root = document.querySelector('main')!
document.querySelector('h1')!.textContent = manifest.title
setAssetBase('/studio-assets/')
const scene = new THREE.Scene()
scene.background = new THREE.Color('#e8e3dd')
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.15
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
const environment = new RoomEnvironment()
const pmrem = new THREE.PMREMGenerator(renderer)
const studioEnvironment = pmrem.fromScene(environment, 0.06)
scene.environment = studioEnvironment.texture
scene.environmentIntensity = 0.72
environment.dispose()
pmrem.dispose()

const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({
  color: '#d8d2ca', roughness: 1,
}))
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor, new THREE.HemisphereLight('#f3f5ff', '#a18c7a', 1.0))
const keyLight = new THREE.DirectionalLight('#fff5e8', 2.1)
keyLight.position.set(-3, 6, 5)
keyLight.castShadow = true
keyLight.shadow.mapSize.set(1024, 1024)
keyLight.shadow.bias = -0.00025
keyLight.shadow.normalBias = 0.012
scene.add(keyLight)
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 80)

function frame(model: THREE.Object3D, width: number, height: number, facing: number, rear: boolean) {
  const box = new THREE.Box3().setFromObject(model, true)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const radius = size.length() / 2
  const sign = facing * (rear ? -1 : 1)
  const aim = new THREE.Vector3(2.6 * sign, 1.8, 4.4 * sign).normalize().multiplyScalar(radius * 4)
  camera.position.copy(center).add(aim)
  camera.near = radius * 0.05
  camera.far = radius * 12
  camera.lookAt(center)
  camera.updateMatrixWorld(true)

  const imageBounds = new THREE.Box2()
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const projected = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse)
        imageBounds.expandByPoint(new THREE.Vector2(projected.x, projected.y))
      }
    }
  }
  const imageSize = imageBounds.getSize(new THREE.Vector2())
  const aspect = width / height
  const halfHeight = Math.max(imageSize.y, imageSize.x / aspect) * 0.58
  // The camera aims at the AABB centre. Fit the complete projected box with padding.
  camera.left = -halfHeight * aspect
  camera.right = halfHeight * aspect
  camera.top = halfHeight
  camera.bottom = -halfHeight
  camera.updateProjectionMatrix()

  floor.position.y = box.min.y - radius * 0.0002
  floor.scale.setScalar(radius * 0.1)
  keyLight.position.set(-3, 6, 5).normalize().multiplyScalar(radius * 5).add(center)
  keyLight.target.position.copy(center)
  keyLight.target.updateMatrixWorld()
  keyLight.shadow.camera.left = keyLight.shadow.camera.bottom = -radius * 1.4
  keyLight.shadow.camera.right = keyLight.shadow.camera.top = radius * 1.4
  keyLight.shadow.camera.near = radius * 0.03
  keyLight.shadow.camera.far = radius * 10
  keyLight.shadow.normalBias = radius * 0.006
  keyLight.shadow.camera.updateProjectionMatrix()
  return box
}

const diagnostics = []
for (const row of manifest.rows) {
  const tile = document.createElement('figure')
  const caption = document.createElement('figcaption')
  caption.textContent = row.label
  tile.append(caption)
  root.append(tile)
  try {
    const width = tile.clientWidth
    const height = Math.round(width * 0.70)
    const model = await loadModel(row.key)
    model.traverse((object) => {
      const mesh = object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>
      if (mesh.isMesh && mesh.material.transmission > 0) mesh.castShadow = false
    })
    scene.add(model)
    const box = frame(model, width, height, row.front === '-z' ? -1 : 1, manifest.rear)
    renderer.setSize(width, height, false)
    renderer.render(scene, camera)
    const thumbnail = new Image(width, height)
    thumbnail.alt = row.label
    thumbnail.src = renderer.domElement.toDataURL('image/png')
    tile.prepend(thumbnail)
    await thumbnail.decode()
    const { calls, triangles } = renderer.info.render
    diagnostics.push({ key: row.key, calls, triangles, min: box.min.toArray(), max: box.max.toArray() })
    scene.remove(model)
  } catch (error) {
    tile.dataset.error = 'true'
    caption.textContent += ' (render failed)'
    diagnostics.push({ key: row.key, error: String(error) })
  }
}
document.body.dataset.ready = 'true'
Object.assign(window, { furnitureDiagnostics: diagnostics })
