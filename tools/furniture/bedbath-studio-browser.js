import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { loadModel } from '/src/engine/models.ts'

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.0
document.body.append(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0xd4cfc7)
const environment = new RoomEnvironment()
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(environment, 0.07).texture
scene.environmentIntensity = 0.72
environment.dispose()
pmrem.dispose()

const floor = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshStandardMaterial({ color: 0xc5bcb0, roughness: 0.88 }))
floor.rotation.x = -Math.PI / 2
floor.position.y = -0.007
floor.receiveShadow = true
scene.add(floor)
const keyLight = new THREE.DirectionalLight(0xfff4e4, 2.5)
keyLight.position.set(-3, 6, 4)
keyLight.shadow.camera.left = -2
keyLight.shadow.camera.right = 2
keyLight.shadow.camera.bottom = -2
keyLight.shadow.camera.top = 2
keyLight.shadow.camera.far = 15
keyLight.shadow.mapSize.set(1024, 1024)
keyLight.shadow.normalBias = 0.012
keyLight.shadow.bias = -0.0002
keyLight.castShadow = true
scene.add(keyLight)
const fill = new THREE.DirectionalLight(0xdce6ff, 0.65)
fill.position.set(4, 3, -3)
scene.add(fill)

const camera = new THREE.OrthographicCamera()
const model = new THREE.Group()
scene.add(model)

window.renderFurniture = async ({ key, yaw = 36, elevation = 31.4, lift = 0 }) => {
  model.clear()
  const asset = await loadModel(key)
  const bounds = new THREE.Box3().setFromObject(asset, true)
  const size = bounds.getSize(new THREE.Vector3())
  const center = bounds.getCenter(new THREE.Vector3())
  const scale = 2 / Math.max(size.x, size.y, size.z)
  model.scale.setScalar(scale)
  model.position.set(-center.x, -bounds.min.y, -center.z).multiplyScalar(scale)
  model.position.y += lift
  model.add(asset)
  const angle = THREE.MathUtils.degToRad(yaw)
  const target = new THREE.Vector3(0, lift + size.y * scale / 2, 0)
  camera.position.set(5 * Math.sin(angle), 5 * Math.tan(THREE.MathUtils.degToRad(elevation)), 5 * Math.cos(angle)).add(target)
  camera.lookAt(target)
  camera.updateMatrixWorld(true)
  model.updateMatrixWorld(true)
  const inverseView = camera.matrixWorldInverse
  const corners = []
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        corners.push(new THREE.Vector3(x, y, z).applyMatrix4(model.matrixWorld).applyMatrix4(inverseView))
      }
    }
  }
  const view = new THREE.Box3().setFromPoints(corners)
  const wide = Math.max(view.max.x, -view.min.x)
  const tall = Math.max(view.max.y, -view.min.y)
  const aspect = innerWidth / innerHeight
  const halfHeight = Math.max(tall, wide / aspect) * 1.13
  Object.assign(camera, { left: -halfHeight * aspect, right: halfHeight * aspect, top: halfHeight, bottom: -halfHeight, near: 0.01, far: 100 })
  camera.updateProjectionMatrix()
  renderer.render(scene, camera)
  let calls = 0
  let triangles = 0
  asset.traverse((node) => {
    if (!node.isMesh) return
    calls += Array.isArray(node.material) ? node.geometry.groups.length : 1
    triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3
  })
  return {
    min: bounds.min.toArray(), max: bounds.max.toArray(), size: size.toArray(), triangles, calls,
    frameTriangles: renderer.info.render.triangles - 2,
    frameCalls: renderer.info.render.calls - 1,
    png: renderer.domElement.toDataURL('image/png'),
  }
}
