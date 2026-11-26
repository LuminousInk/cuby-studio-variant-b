import * as THREE from 'three'
import { WebGLPathTracer } from 'three-gpu-pathtracer'
import { loadHdri } from './engine/sky'
const canvas = document.getElementById('c') as HTMLCanvasElement
const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true })
renderer.setSize(480, 300, false)
renderer.toneMapping = THREE.AgXToneMapping
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(50, 480 / 300, 0.1, 100)
camera.position.set(3, 2, 5); camera.lookAt(0, 0.5, 0)
const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#c08050', roughness: 0.6 }))
box.position.y = 0.5
const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#888888', roughness: 0.9 }))
scene.add(box, floor)
const sun = new THREE.DirectionalLight('#fff0d0', 3); sun.position.set(5, 6, 3); scene.add(sun)
const mode = new URLSearchParams(location.search).get('env') ?? 'hdr'
;(async () => {
  if (mode === 'hdr') { const h = await loadHdri('day', renderer); scene.environment = h.texture; scene.background = h.texture }
  else if (mode === 'grad') { scene.background = new THREE.Color('#88aacc') }
  const pt = new WebGLPathTracer(renderer)
  pt.tiles.set(1, 1)
  pt.setScene(scene, camera)
  let n = 0
  const tick = () => { pt.renderSample(); n++; (window as unknown as { n: number }).n = pt.samples; if (n < 400) requestAnimationFrame(tick) }
  tick()
  document.body.dataset.ready = '1'
})()
