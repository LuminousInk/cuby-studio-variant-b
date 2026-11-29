import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  LinearFilter, MathUtils, PerspectiveCamera, RepeatWrapping, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
} from 'three'
import type { Texture } from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { IconWalk } from './icons'
import type { PhotoPose, PresentationHome } from './presentationData'
import { viewPose } from './presentationData'
import { usePresentationPointers } from './presentationGestures'

type Stops = PresentationHome['stops']
const pitchLimit = Math.PI * 0.47

class SphereRenderer {
  readonly camera = new PerspectiveCamera()
  private readonly renderer: WebGLRenderer
  private readonly material = new ShaderMaterial({
    uniforms: {
      panorama: { value: null as Texture | null },
      inverseProjection: { value: this.camera.projectionMatrixInverse },
      cameraWorld: { value: this.camera.matrixWorld },
    },
    vertexShader: /* glsl */ `
      varying vec2 screen;
      void main() {
        screen = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D panorama;
      uniform mat4 inverseProjection;
      uniform mat4 cameraWorld;
      varying vec2 screen;
      void main() {
        const float pi = 3.14159265359;
        vec3 ray = normalize(mat3(cameraWorld) * (inverseProjection * vec4(screen, 1.0, 1.0)).xyz);
        vec2 uv = vec2(0.5 + atan(ray.z, ray.x) / (2.0 * pi), 1.0 - acos(clamp(ray.y, -1.0, 1.0)) / pi);
        gl_FragColor = texture2D(panorama, uv);
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
  })
  private readonly quad = new FullScreenQuad(this.material)

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, depth: false, powerPreference: 'low-power' })
  }

  resize(width: number, height: number) {
    this.renderer.setPixelRatio(Math.min(1.75, devicePixelRatio))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
  }

  setImage(texture: Texture | null) {
    this.material.uniforms.panorama.value = texture
    if (!texture) this.renderer.clear()
  }

  get hasImage() { return this.material.uniforms.panorama.value !== null }

  displayFov(fov: number) {
    // Preserve a useful horizontal angle in a narrow viewport.
    const vertical = Math.tan(MathUtils.degToRad(fov / 2)) * Math.max(1, 0.78 / this.camera.aspect)
    return Math.min(105, MathUtils.radToDeg(2 * Math.atan(vertical)))
  }

  draw(pose: PhotoPose) {
    if (!this.hasImage) return
    this.camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ')
    this.camera.fov = this.displayFov(pose.fov)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    this.quad.render(this.renderer)
  }

  dispose() {
    this.quad.dispose()
    this.material.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

export function PhotoSphere({ stops, index, onStop, onExplore }: {
  stops: Stops
  index: number
  onStop: (index: number) => void
  onExplore: (pose: PhotoPose) => void
}) {
  const stop = stops[index]
  const pose = useRef(viewPose(stop.view))
  const canvas = useRef<HTMLCanvasElement>(null)
  const hotspot = useRef<HTMLButtonElement>(null)
  const renderer = useRef<SphereRenderer | null>(null)
  const frame = useRef(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const nextIndex = (index + 1) % stops.length
  const next = stops[nextIndex]
  const bearing = useRef(new Vector3(0, 0, -1))
  const projected = useRef(new Vector3())

  function invalidate() {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      const sphere = renderer.current
      const button = hotspot.current
      if (!sphere || !button) return
      sphere.draw(pose.current)
      const camera = sphere.camera
      const point = projected.current.copy(bearing.current).project(camera)
      const visible = point.z < 1 && Math.abs(point.x) < 0.78 && Math.abs(point.y) < 0.75
      button.hidden = !visible
      if (!visible) return
      const inset = `${button.offsetWidth / 2 + 8}px`
      button.style.left = `clamp(${inset}, ${(0.5 + 0.5 * point.x) * 100}%, calc(100% - ${inset}))`
      button.style.top = `${(0.5 - 0.5 * point.y) * 100}%`
    })
  }

  useLayoutEffect(() => {
    const element = canvas.current!
    let sphere: SphereRenderer
    try { sphere = new SphereRenderer(element) }
    catch { setStatus('error'); return }
    renderer.current = sphere
    const resize = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width > 0 && height > 0) {
        sphere.resize(width, height)
        invalidate()
      }
    })
    resize.observe(element)
    const lost = (event: Event) => { event.preventDefault(); setStatus('error') }
    const restored = () => {
      if (sphere.hasImage) setStatus('ready')
    }
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', restored)
    return () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      resize.disconnect()
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', restored)
      renderer.current = null
      sphere.dispose()
    }
  }, [])

  useEffect(() => {
    const sphere = renderer.current
    if (!sphere) return
    pose.current = viewPose(stop.view)
    bearing.current.set(
      next.view.pos[0] - stop.view.pos[0],
      -0.13 * Math.hypot(next.view.pos[0] - stop.view.pos[0], next.view.pos[2] - stop.view.pos[2]),
      next.view.pos[2] - stop.view.pos[2],
    ).normalize()
    setStatus('loading')
    sphere.setImage(null)
    let active = true
    const texture = new TextureLoader().load(stop.src, (loaded) => {
      if (!active) { loaded.dispose(); return }
      loaded.colorSpace = SRGBColorSpace
      loaded.wrapS = RepeatWrapping
      loaded.minFilter = LinearFilter
      loaded.generateMipmaps = false
      sphere.setImage(loaded)
      setStatus('ready')
    }, undefined, () => { if (active) setStatus('error') })
    return () => { active = false; texture.dispose() }
  }, [stop, next])

  useLayoutEffect(() => {
    if (status === 'ready') invalidate()
  }, [status])

  function move(x: number, y: number, zoom = 1) {
    const current = pose.current
    current.yaw += x
    current.pitch = MathUtils.clamp(current.pitch + y, -pitchLimit, pitchLimit)
    current.fov = MathUtils.clamp(current.fov / zoom, 26, 92)
    invalidate()
  }

  function reset() {
    pose.current = viewPose(stop.view)
    invalidate()
  }

  const pointers = usePresentationPointers((from, to, pinch) => {
    const height = canvas.current?.clientHeight ?? 1
    const fov = renderer.current?.camera.fov ?? pose.current.fov
    const angle = MathUtils.degToRad(fov) / height
    move((to.x - from.x) * angle, (to.y - from.y) * angle, pinch)
  })

  useEffect(() => {
    const element = canvas.current!
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      move(0, 0, Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.032 : 0.002)))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])

  return (
    <>
      <div className="presentation-panorama" aria-busy={status === 'loading'} data-status={status}>
        <canvas ref={canvas} className="presentation-sphere" tabIndex={0}
          aria-label={`360 degree panorama of ${stop.view.name}. Drag or use arrow keys to look around.`} {...pointers}
          onKeyDown={(event) => {
            switch (event.key) {
              case 'ArrowLeft': move(0.14, 0); break
              case 'ArrowRight': move(-0.14, 0); break
              case 'ArrowUp': move(0, 0.14); break
              case 'ArrowDown': move(0, -0.14); break
              case '+': case '=': move(0, 0, 1.2); break
              case '-': move(0, 0, 1 / 1.2); break
              case '0': reset(); break
              default: return
            }
            event.preventDefault()
          }} />
        <button ref={hotspot} type="button" className="presentation-hotspot" hidden
          onClick={() => { onStop(nextIndex); canvas.current?.focus({ preventScroll: true }) }}>
          <IconWalk size={19} /><span>{next.view.name}</span>
        </button>
        {status !== 'ready' && <div className="presentation-status" role="status">
          {status === 'loading' ? 'Loading panorama…' : 'This panorama could not load.'}
        </div>}
        <div className="presentation-pano-actions" role="group" aria-label="Panorama zoom">
          <button aria-label="Zoom out" onClick={() => move(0, 0, 1 / 1.2)}>−</button>
          <button aria-label="Reset view" onClick={reset}>↺</button>
          <button aria-label="Zoom in" onClick={() => move(0, 0, 1.2)}>+</button>
        </div>
      </div>
      <div className="presentation-tour-footer">
        <div className="presentation-stops" role="group" aria-label="Tour stops">
          {stops.map(({ view }, i) => <button key={view.id} aria-pressed={i === index} onClick={() => onStop(i)}>{view.name}</button>)}
        </div>
        <button className="presentation-primary" onClick={() => onExplore({
          ...pose.current, fov: renderer.current?.displayFov(pose.current.fov) ?? pose.current.fov,
        })}>Explore in 3D <IconWalk size={17} /></button>
      </div>
    </>
  )
}
