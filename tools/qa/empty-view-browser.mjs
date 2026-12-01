// Loaded only by the local Playwright audit. Draw the settled scene's opaque
// geometry into a 48×48 material-class buffer using the active walk projection.
import { Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Scene, ShaderMaterial, Vector4, WebGLRenderTarget } from './three.module.js'

const grid = 48
const lowerRows = Math.round(grid * 0.55)
const floorKeys = new Set(['floorWood', 'floorTile', 'floorStone', 'floorCarpet', 'concrete', 'deck', 'deckIpe', 'pavers', 'stair'])

function coverage(pixels) {
  const bare = new Uint8Array(grid ** 2)
  let lower = 0
  for (let index = 0; index < bare.length; index++) {
    bare[index] = Number(pixels[index * 4] === 255)
    // Render-target rows start at the bottom of the screen.
    if (index < lowerRows * grid) lower += bare[index]
  }
  let largest = 0
  for (let start = 0; start < bare.length; start++) {
    if (!bare[start]) continue
    const queue = [start]
    bare[start] = 0
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head]
      const x = index % grid
      const neighbours = [index - grid, index + grid]
      if (x > 0) neighbours.push(index - 1)
      if (x < grid - 1) neighbours.push(index + 1)
      for (const next of neighbours) {
        if (!bare[next]) continue
        bare[next] = 0
        queue.push(next)
      }
    }
    largest = Math.max(largest, queue.length)
  }
  const lowerBare = lower / (lowerRows * grid)
  const largestBlob = largest / bare.length
  return { lowerBare, largestBlob, empty: lowerBare > 0.45 || largestBlob > 0.30 }
}

export function materialPass(engine) {
  const { renderer, camera, home, furnitureRoot } = engine
  const scene = new Scene()
  scene.background = new Color(0)
  const opaque = [0, 1, 2].map(side => new MeshBasicMaterial({ color: 0, side, toneMapped: false }))
  const floor = new ShaderMaterial({
    vertexShader: `varying vec3 surfaceNormal;
      void main() {
        surfaceNormal = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec3 surfaceNormal;
      void main() { gl_FragColor = vec4(step(0.9, normalize(surfaceNormal).y), 0.0, 0.0, 1.0); }`,
  })
  const invisible = new MeshBasicMaterial({ visible: false })
  const target = new WebGLRenderTarget(grid, grid, { depthBuffer: true })
  const pixels = new Uint8Array(grid ** 2 * 4)
  const walkables = new Set(home.walkables)
  for (const root of [home.root, furnitureRoot]) {
    root.updateWorldMatrix(true, true)
    root.traverseVisible(source => {
      if (!source.isMesh || source.userData.contactSamples || source.userData.matKey === 'glass') return
      const classify = material => {
        if (!material.visible || material.transparent && material.opacity < 0.4) return invisible
        return walkables.has(source) && floorKeys.has(source.userData.matKey ?? material.name) ? floor : opaque[material.side]
      }
      const material = Array.isArray(source.material) ? source.material.map(classify) : classify(source.material)
      const instances = source.isInstancedMesh2 ? source.instancesCount : source.isInstancedMesh ? source.count : 0
      if (source.isInstancedMesh && !instances) return
      const proxy = instances ? new InstancedMesh(source.geometry, material, instances) : new Mesh(source.geometry, material)
      if (instances) {
        const matrix = new Matrix4()
        for (let index = 0; index < instances; index++) {
          source.getMatrixAt(index, matrix)
          proxy.setMatrixAt(index, matrix)
        }
      }
      proxy.matrixAutoUpdate = false
      proxy.matrix.copy(source.matrixWorld)
      proxy.visible = true
      scene.add(proxy)
    })
  }
  return {
    measure() {
      camera.updateMatrixWorld(true)
      const previous = renderer.getRenderTarget()
      const viewport = renderer.getViewport(new Vector4())
      const scissorTest = renderer.getScissorTest()
      try {
        renderer.setRenderTarget(target)
        renderer.setScissorTest(false)
        renderer.clear()
        renderer.render(scene, camera)
        renderer.readRenderTargetPixels(target, 0, 0, grid, grid, pixels)
        return coverage(pixels)
      } finally {
        renderer.setRenderTarget(previous)
        if (!previous) renderer.setViewport(viewport)
        renderer.setScissorTest(scissorTest)
      }
    },
    dispose() {
      scene.traverse(object => { if (object.isInstancedMesh) object.dispose() })
      target.dispose()
      floor.dispose()
      invisible.dispose()
      opaque.forEach(material => material.dispose())
    },
  }
}
