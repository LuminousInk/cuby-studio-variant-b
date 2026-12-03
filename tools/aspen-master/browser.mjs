import * as THREE from 'three'
import { cameraAt } from './camera.mjs'
import { buildScene } from './scene.mjs'

window.aspenMaster = (async () => {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(window.innerWidth, window.innerHeight)
  document.body.append(renderer.domElement)
  const view = new THREE.PerspectiveCamera(45.7, window.innerWidth / window.innerHeight, 0.15, 12500)
  const world = await buildScene(renderer)

  return (t) => {
    const { position, target, fov } = cameraAt(t)
    view.position.fromArray(position)
    view.lookAt(...target)
    view.fov = fov
    view.updateProjectionMatrix()
    world.setTime(t)
    renderer.render(world.scene, view)
    return {
      jpeg: renderer.domElement.toDataURL('image/jpeg', 0.95).split(',')[1],
      ...renderer.info.render,
    }
  }
})()
