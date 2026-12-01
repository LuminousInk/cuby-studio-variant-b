import * as THREE from 'three'
import { canvasTex, texSet, TEXTILE_ALBEDO_MAX } from '../../engine/materials'
import { num, str } from '../kit'
import type { Params } from '../kit'

const cache = new WeakMap<THREE.Material, Map<string, THREE.Material>>()

export function wovenRug(source: THREE.Material, p: Params, width: number): THREE.Material {
  if (!(source instanceof THREE.MeshStandardMaterial)) return source
  const motif = str(p, 'pattern', 'bound-oat')
  const stripe = motif === 'stripe'
  const field = str(p, 'field', '#e7dbc3')
  const line = str(p, 'line', '#426b7f')
  const lineW = num(p, 'lineW', 0.055)
  const key = JSON.stringify([motif, field, line, stripe ? [lineW, width] : 0])
  const materials = cache.get(source) ?? new Map<string, THREE.Material>()
  cache.set(source, materials)
  const loaded = materials.get(key)
  if (loaded) return loaded

  const W = 640, H = 432
  const map = canvasTex(W, H, (ctx) => {
    const rect = (color: string, x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = color
      ctx.fillRect(x, y, w, h)
    }
    const ellipse = (color: string, x: number, y: number, rx: number, ry: number, from = 0, to = Math.PI * 2) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, 0, from, to)
      ctx.closePath()
      ctx.fill()
    }
    rect(field, 0, 0, W, H)
    if (stripe) {
      for (const end of [-1, 1]) for (let i = 0; i < 3; i++) {
        const y = H * (0.5 + end * (0.5 - (0.12 + i * lineW * 1.55) / width))
        const h = H * lineW / width
        rect(line, 0, y - h / 2, W, h)
      }
    } else if (motif === 'bauhaus') {
      ellipse('#bc892d', 191, 157, 139, 108)
      ellipse('#356961', 376, 231, 111, 121, -Math.PI / 2, Math.PI / 2)
      ellipse('#af5735', 485, 223, 97, 84)
      ellipse('#61432e', 278, 271, 104, 82, 0, Math.PI)
      rect('#9b732b', 372, 106, 196, 24)
      rect('#39635c', 50, 306, 192, 26)
      ctx.strokeStyle = '#49413a'
      ctx.lineWidth = 6
      ctx.strokeRect(15, 13, W - 30, H - 26)
    } else if (motif === 'vintage') {
      rect('#9b624d', 0, 0, W, H)
      rect('#b69165', 15, 13, W - 30, H - 26)
      rect('#86684f', 30, 28, W - 60, H - 56)
      rect(field, 48, 43, W - 96, H - 86)
      const diamond = (cx: number, cy: number, rx: number, ry: number, color: string) => {
        ctx.fillStyle = color
        ctx.beginPath()
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4
          const step = i % 2 ? 0.78 : 1
          ctx.lineTo(cx + rx * step * Math.cos(a), cy + ry * step * Math.sin(a))
        }
        ctx.closePath()
        ctx.fill()
      }
      for (const x of [134, 320, 506]) {
        diamond(x, 216, 87, 103, '#976551')
        diamond(x, 216, 72, 86, '#d6bb91')
        diamond(x, 216, 52, 64, '#5a645f')
        diamond(x, 216, 27, 36, '#bf906a')
        diamond(x, 216, 14, 18, '#e0c4a0')
      }
      for (let i = 0; i < 19; i++) for (const y of [21, 411, 76, 356]) {
        diamond(41 + i * 31, y, 9, 6, y === 21 || y === 411 ? '#ead4a7' : '#a67559')
      }
    } else if (motif === 'carved') {
      for (let i = 0; i < 9; i++) {
        ctx.beginPath()
        ctx.moveTo(-25, 200 + i * 16)
        ctx.bezierCurveTo(230, 186 + i * 16, 333, 408 + i * 13, 661, 294 + i * 15)
        ctx.strokeStyle = i % 2 ? '#d4bca2' : '#c8ac90'
        ctx.lineWidth = 5
        ctx.stroke()
      }
    } else {
      ctx.strokeStyle = '#504a39'
      ctx.lineWidth = 14
      ctx.strokeRect(5, 5, W - 10, H - 10)
      ctx.strokeStyle = '#ad9f80'
      ctx.lineWidth = 4
      ctx.strokeRect(22, 18, W - 44, H - 36)
      for (const x of [W / 3, W * 2 / 3]) rect('#b8a98a', x, 22, 4, H - 44)
    }

    const pile = ctx.getImageData(0, 0, W, H)
    const maxValue = Math.floor(255 * THREE.ColorManagement.workingToColorSpace(
      new THREE.Color().setScalar(TEXTILE_ALBEDO_MAX), THREE.SRGBColorSpace).r)
    let seed = 883
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const fibre = (seed / 4294967296 - 0.5) * 28 + 3 * Math.sin(x * 1.57) * Math.cos(y * 1.7)
      const abrash = 5 * Math.sin(y * 0.064 + Math.sin(x * 0.021)) + 4 * Math.cos(y * 0.015)
      const i = (y * W + x) * 4
      for (let c = 0; c < 3; c++) pile.data[i + c] += fibre + abrash
      const peak = Math.max(pile.data[i], pile.data[i + 1], pile.data[i + 2])
      if (peak > maxValue) for (let c = 0; c < 3; c++) pile.data[i + c] *= maxValue / peak
    }
    ctx.putImageData(pile, 0, 0)
  })
  map.channel = 3
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  const material = source.clone()
  const pile = texSet('boucle_detail', 0.12)
  material.map = map
  material.color.set('#ffffff')
  material.normalMap = pile.normalMap
  material.normalScale.setScalar(0.27)
  material.roughnessMap = pile.arm
  material.roughness = 1
  materials.set(key, material)
  return material
}
