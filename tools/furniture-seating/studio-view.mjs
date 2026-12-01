import * as THREE from '../../live/node_modules/three/build/three.module.js'
import { RoomEnvironment } from '../../live/node_modules/three/examples/jsm/environments/RoomEnvironment.js'
import { loadModel } from '../../live/src/engine/models.ts'

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.16
document.body.append(renderer.domElement)

const studio = new THREE.Scene()
studio.background = new THREE.Color('#e8e4dd')
const generator = new THREE.PMREMGenerator(renderer)
const room = new RoomEnvironment()
studio.environment = generator.fromScene(room, 0.08).texture
studio.environmentIntensity = 0.58
room.dispose()
generator.dispose()

const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: '#e4dfd6', roughness: 0.92 }))
floor.rotation.x = -Math.PI / 2
floor.position.y = -0.003
floor.receiveShadow = true
studio.add(floor, new THREE.HemisphereLight('#fff9f0', '#a6a1a0', 1.05))

const key = new THREE.DirectionalLight('#fff5e8', 2.05)
key.position.set(-3, 6, 4)
key.castShadow = true
Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 0.3, far: 16 })
key.shadow.mapSize.set(1024, 1024)
key.shadow.normalBias = 0.015
studio.add(key)

const camera = new THREE.PerspectiveCamera(39, 1, 0.04, 240)
let previous

window.renderModel = async ({ key: name, yaw = 0, width, height, close = false, lod = false, measure = false }) => {
  if (previous) studio.remove(previous)
  const model = (await loadModel(lod ? `${name}-lod50` : name)).clone(true)
  const bounds = new THREE.Box3().setFromObject(model)
  const size = bounds.getSize(new THREE.Vector3())
  const center = bounds.getCenter(new THREE.Vector3())
  const pivot = new THREE.Group()
  model.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z))
  const scale = Math.max(...size.toArray()) > 8 ? 1 / Math.max(...size.toArray()) : 1
  pivot.scale.setScalar(scale)
  pivot.rotation.y = THREE.MathUtils.degToRad(yaw)
  pivot.add(model)
  studio.add(pivot)
  previous = pivot

  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  const target = new THREE.Vector3(0, size.y * scale * 0.48, 0)
  const distance = close ? 1.5 : Math.max(size.x, size.y * camera.aspect, size.z) * scale * 1.58
  camera.position.copy(new THREE.Vector3(0.52, 0.30, 0.81).normalize().multiplyScalar(distance)).add(target)
  camera.lookAt(target)
  renderer.render(studio, camera)

  let fps
  if (measure) {
    const gl = renderer.getContext()
    const pixel = new Uint8Array(4)
    const readFrame = () => gl.readPixels(width >> 1, height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    readFrame()
    const start = performance.now()
    for (let frame = 0; frame < 3; frame += 1) {
      renderer.render(studio, camera)
      readFrame()
    }
    fps = 3000 / (performance.now() - start)
  }
  let draws = 0
  model.traverse(object => {
    if (object.isMesh) draws += Array.isArray(object.material) ? object.geometry.groups.length : 1
  })
  return { image: renderer.domElement.toDataURL('image/png'), draws, frame: { ...renderer.info.render }, size: size.toArray(), fps }
}
