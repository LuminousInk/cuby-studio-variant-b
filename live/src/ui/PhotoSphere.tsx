import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Euler, LinearFilter, MathUtils, PerspectiveCamera, Quaternion, RepeatWrapping, ShaderMaterial, SRGBColorSpace, Texture, Vector3, WebGLRenderer,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { IconNext, IconPrev, IconWalk } from './icons'
import type { PhotoPose, PresentationHome } from './presentationData'
import { handoff, handoffMs } from './motion'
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
    this.material.uniforms.panorama.value?.dispose()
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
    this.setImage(null)
    this.quad.dispose()
    this.material.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

const motionPreference = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function loadImage(src: string, ready: (image: HTMLImageElement) => void, error?: () => void) {
  const image = new Image()
  image.decoding = 'async'
  image.onload = () => ready(image)
  image.onerror = () => error?.()
  image.src = src
  return () => {
    image.onload = image.onerror = null
    image.removeAttribute('src')
  }
}

function panoramaTexture(image: HTMLImageElement) {
  const texture = new Texture(image)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.minFilter = LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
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
  const overlay = useRef<HTMLCanvasElement>(null)
  const caption = useRef<HTMLDivElement>(null)
  const renderer = useRef<SphereRenderer | null>(null)
  const dissolve = useRef<Animation | null>(null)
  const frame = useRef(0)
  const velocity = useRef({ x: 0, y: 0, at: 0 })
  const drifting = useRef(false)
  const swipeStart = useRef<{ x: number; y: number } | null>(null)
  const lastSwipe = useRef(-Infinity)
  const calibration = useRef<Pick<PhotoPose, 'yaw' | 'pitch'> | null>(null)
  const [status, setStatus] = useState<'loading' | 'preview' | 'ready' | 'error'>('loading')
  const [gyro, setGyro] = useState<'off' | 'on' | 'denied'>('off')
  const [canOrient] = useState(() => matchMedia('(pointer: coarse)').matches && 'DeviceOrientationEvent' in window)

  function move(x: number, y: number, zoom = 1) {
    const current = pose.current
    current.yaw = MathUtils.euclideanModulo(current.yaw + x + Math.PI, 2 * Math.PI) - Math.PI
    current.pitch = MathUtils.clamp(current.pitch + y, -pitchLimit, pitchLimit)
    current.fov = MathUtils.clamp(current.fov / zoom, 26, 92)
  }

  function invalidate() {
    if (frame.current) return
    frame.current = requestAnimationFrame((now) => {
      frame.current = 0
      if (drifting.current) {
        const speed = velocity.current
        const dt = Math.min(33, now - speed.at)
        speed.at = now
        move(speed.x * dt, speed.y * dt)
        const decay = Math.exp(-dt / 160)
        speed.x *= decay
        speed.y *= decay
        drifting.current = Math.hypot(speed.x, speed.y) > 0.000035
      }
      renderer.current?.draw(pose.current)
      if (drifting.current) invalidate()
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
      if (sphere.hasImage) { setStatus('ready'); invalidate() }
    }
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', restored)
    return () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      dissolve.current?.cancel()
      resize.disconnect()
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', restored)
      renderer.current = null
      sphere.dispose()
    }
  }, [])

  useLayoutEffect(() => {
    const sphere = renderer.current
    const image = canvas.current
    const outgoing = overlay.current
    if (!sphere || !image || !outgoing) return
    drifting.current = false
    dissolve.current?.cancel()
    if (sphere.hasImage && !motionPreference()) {
      // The outgoing image is a small viewport bitmap. Release its 4K texture before loading the next.
      sphere.draw(pose.current)
      outgoing.width = Math.min(640, image.width)
      outgoing.height = Math.max(1, Math.round(outgoing.width * image.height / image.width))
      outgoing.getContext('2d')?.drawImage(image, 0, 0, outgoing.width, outgoing.height)
      outgoing.hidden = false
    } else if (motionPreference()) {
      outgoing.hidden = true
    }
    sphere.setImage(null)
    pose.current = viewPose(stop.view)
    calibration.current = null
    setStatus('loading')
    let full = false
    function show(bitmap: HTMLImageElement, ready: boolean) {
      if (full || renderer.current !== sphere) return
      full = ready
      sphere!.setImage(panoramaTexture(bitmap))
      sphere!.draw(pose.current)
      setStatus(ready ? 'ready' : 'preview')
      if (!outgoing!.hidden && !dissolve.current) {
        const easing = Array.isArray(handoff.ease) ? `cubic-bezier(${handoff.ease.join(',')})` : 'ease-out'
        const animation = outgoing!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: handoffMs, easing, fill: 'forwards' })
        dissolve.current = animation
        animation.onfinish = () => {
          outgoing!.hidden = true
          outgoing!.width = outgoing!.height = 1
          animation.cancel()
          dissolve.current = null
        }
      }
    }
    const cancelBlur = stop.blur && loadImage(stop.blur, (bitmap) => show(bitmap, false))
    const cancelImage = loadImage(stop.src, (bitmap) => show(bitmap, true), () => {
      full = true
      outgoing.hidden = true
      setStatus('error')
    })
    return () => {
      cancelImage()
      cancelBlur && cancelBlur()
      dissolve.current?.cancel()
      dissolve.current = null
    }
  }, [stop])

  useLayoutEffect(() => {
    const row = caption.current
    const selected = row?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    if (!row || !selected) return
    const left = selected.offsetLeft - row.offsetLeft
    if (left < row.scrollLeft || left + selected.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: left - (row.clientWidth - selected.offsetWidth) / 2, behavior: motionPreference() ? 'instant' : 'smooth' })
    }
  }, [index])

  function changeStation(direction: number) {
    onStop(MathUtils.euclideanModulo(index + direction, stops.length))
  }

  function adjust(x: number, y: number, zoom = 1) {
    drifting.current = false
    if ((x || y) && gyro === 'on') setGyro('off')
    move(x, y, zoom)
    invalidate()
  }

  function reset() {
    drifting.current = false
    pose.current = viewPose(stop.view)
    calibration.current = null
    invalidate()
  }

  const pointers = usePresentationPointers((from, to, pinch, count) => {
    const height = canvas.current?.clientHeight || 1
    const angle = MathUtils.degToRad(renderer.current?.camera.fov ?? pose.current.fov) / height
    const dx = (to.x - from.x) * angle, dy = (to.y - from.y) * angle
    const now = performance.now()
    const speed = velocity.current
    const dt = MathUtils.clamp(now - speed.at, 8, 50)
    speed.x = count === 1 ? 0.45 * speed.x + 0.55 * MathUtils.clamp(dx / dt, -0.006, 0.006) : 0
    speed.y = count === 1 ? 0.45 * speed.y + 0.55 * MathUtils.clamp(dy / dt, -0.006, 0.006) : 0
    speed.at = now
    adjust(dx, dy, pinch)
  }, () => {
    drifting.current = false
    velocity.current = { x: 0, y: 0, at: performance.now() }
  }, (released) => {
    drifting.current = released && !motionPreference() && performance.now() - velocity.current.at < 90
    invalidate()
  })

  useEffect(() => {
    const element = canvas.current!
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      move(0, 0, Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.032 : 0.002)))
      invalidate()
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])

  async function toggleGyro() {
    if (gyro === 'on') { setGyro('off'); return }
    try {
      const orientation = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
        requestPermission?: () => Promise<string>
      }
      if (orientation.requestPermission && await orientation.requestPermission() !== 'granted') {
        setGyro('denied')
        return
      }
      drifting.current = false
      calibration.current = null
      setGyro('on')
    } catch { setGyro('denied') }
  }

  useEffect(() => {
    if (gyro !== 'on') return
    const rotation = new Quaternion()
    const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)
    const roll = new Quaternion()
    const z = new Vector3(0, 0, 1)
    const aim = new Vector3()
    const euler = new Euler(0, 0, 0, 'YXZ')
    const rad = MathUtils.degToRad
    let previousAngle: number | undefined
    const wait = window.setTimeout(() => setGyro('denied'), 1800)
    const orient = ({ alpha, beta, gamma }: DeviceOrientationEvent) => {
      if (alpha === null || beta === null || gamma === null) return
      clearTimeout(wait)
      const angle = screen.orientation?.angle ?? window.orientation ?? 0
      if (previousAngle !== angle) calibration.current = null
      previousAngle = angle
      rotation.setFromEuler(euler.set(rad(beta), rad(alpha), -rad(gamma), 'YXZ'))
        .multiply(tilt).multiply(roll.setFromAxisAngle(z, -rad(angle)))
      aim.set(0, 0, -1).applyQuaternion(rotation)
      const yaw = Math.atan2(-aim.x, -aim.z)
      const pitch = Math.asin(MathUtils.clamp(aim.y, -1, 1))
      const current = pose.current
      const base = calibration.current ??= { yaw: current.yaw - yaw, pitch: current.pitch - pitch }
      const turn = MathUtils.euclideanModulo(yaw + base.yaw - current.yaw + Math.PI, 2 * Math.PI) - Math.PI
      move(0.45 * turn, 0.45 * (pitch + base.pitch - current.pitch))
      invalidate()
    }
    window.addEventListener('deviceorientation', orient)
    return () => {
      clearTimeout(wait)
      window.removeEventListener('deviceorientation', orient)
    }
  }, [gyro])

  return (
    <>
      <div className="presentation-panorama" aria-busy={status === 'loading' || status === 'preview'} data-status={status}>
        <canvas ref={canvas} className="presentation-sphere" tabIndex={0}
          aria-label={`360 degree panorama of ${stop.view.name}. Drag or use W A S D to look around. Left and right arrows change rooms.`}
          {...pointers}
          onKeyDown={(event) => {
            switch (event.key) {
              case 'ArrowLeft': changeStation(-1); break
              case 'ArrowRight': changeStation(1); break
              case 'a': adjust(0.14, 0); break
              case 'd': adjust(-0.14, 0); break
              case 'w': case 'ArrowUp': adjust(0, 0.14); break
              case 's': case 'ArrowDown': adjust(0, -0.14); break
              case '+': case '=': adjust(0, 0, 1.2); break
              case '-': adjust(0, 0, 1 / 1.2); break
              case '0': reset(); break
              default: return
            }
            event.preventDefault()
          }} />
        <canvas ref={overlay} className="presentation-sphere-outgoing" hidden aria-hidden="true" />
        {(status === 'error' || status === 'loading' && !stop.blur) && <div className="presentation-status" role="status">
          {status === 'error' ? 'This panorama could not load.' : 'Loading panorama…'}
        </div>}
      </div>
      <div className="presentation-tour-footer">
        <div className="presentation-tour-picker">
          {stops.length > 1 && <button className="presentation-icon" aria-label="Previous room" onClick={() => changeStation(-1)}><IconPrev size={17} /></button>}
          <div ref={caption} className="presentation-stops" role="group" aria-label="Tour rooms"
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
              event.preventDefault()
              const next = MathUtils.euclideanModulo(index + (event.key === 'ArrowRight' ? 1 : -1), stops.length)
              onStop(next)
              caption.current?.querySelectorAll('button')[next]?.focus({ preventScroll: true })
            }}
            onTouchStart={(event) => {
              if (event.touches.length === 1) swipeStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }
            }}
            onTouchEnd={(event) => {
              const start = swipeStart.current
              swipeStart.current = null
              if (!start) return
              const dx = event.changedTouches[0].clientX - start.x
              const dy = event.changedTouches[0].clientY - start.y
              if (Math.abs(dx) < 42 || Math.abs(dx) < 1.5 * Math.abs(dy)) return
              lastSwipe.current = performance.now()
              changeStation(dx < 0 ? 1 : -1)
            }}
            onTouchCancel={() => { swipeStart.current = null }}>
            {stops.map(({ view }, i) => <button key={view.id} aria-pressed={i === index}
              onClick={(event) => { if (!event.detail || performance.now() - lastSwipe.current > 400) onStop(i) }}>{view.name}</button>)}
          </div>
          {stops.length > 1 && <button className="presentation-icon" aria-label="Next room" onClick={() => changeStation(1)}><IconNext size={17} /></button>}
          {stops.length > 1 && <select className="presentation-stop" aria-label="Tour stop" value={index}
            onChange={(event) => onStop(Number(event.currentTarget.value))}>
            {stops.map(({ view }, i) => <option key={view.id} value={i}>{view.name}</option>)}
          </select>}
        </div>
        <div className="presentation-tour-actions">
          <div className="presentation-pano-actions" role="group" aria-label="Panorama controls">
            <button aria-label="Zoom out" onClick={() => adjust(0, 0, 1 / 1.2)}>−</button>
            <button aria-label="Reset view" onClick={reset}>↺</button>
            <button aria-label="Zoom in" onClick={() => adjust(0, 0, 1.2)}>+</button>
            {canOrient && <button className="presentation-gyro" aria-pressed={gyro === 'on'} onClick={toggleGyro}
              aria-label={gyro === 'denied' ? 'Motion unavailable' : 'Motion look'} title={gyro === 'denied' ? 'Motion unavailable' : 'Motion look'}>
              Motion
            </button>}
          </div>
          <button className="presentation-walk" onClick={() => onExplore({
            ...pose.current, fov: renderer.current?.displayFov(pose.current.fov) ?? pose.current.fov,
          })}><IconWalk size={17} /> Walk here in 3D</button>
        </div>
      </div>
    </>
  )
}
