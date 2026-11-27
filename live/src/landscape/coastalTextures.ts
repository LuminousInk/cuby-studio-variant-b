import * as THREE from 'three'
import { mulberry } from '../builder/geo'
import { preserveFoliageCoverage } from './foliageMipmaps'

export type CoastalTexture = 'fan' | 'king' | 'fan-bark' | 'king-bark' | 'scrub' | 'lavender' | 'rosemary'

export function coastalAlphaCutoff(kind: CoastalTexture): number {
  return kind === 'fan' || kind === 'king' ? 0.40 : 0.36
}

const textures = new Map<CoastalTexture, THREE.CanvasTexture>()

export function coastalTexture(kind: CoastalTexture): THREE.CanvasTexture {
  const cached = textures.get(kind)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = kind.endsWith('-bark') ? 256 : 512
  canvas.height = kind === 'fan' || kind.endsWith('-bark') ? 1024 : 512
  const ctx = canvas.getContext('2d')!
  if (kind === 'fan-bark' || kind === 'king-bark') bark(ctx, canvas.width, canvas.height, kind === 'king-bark')
  else if (kind === 'fan') {
    fan(ctx, false)
    ctx.translate(0, 512)
    fan(ctx, true)
  } else if (kind === 'king') feather(ctx)
  else sprayAtlas(ctx, kind)

  const texture = new THREE.CanvasTexture(canvas)
  texture.name = 'coastal-' + kind
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  if (!kind.endsWith('-bark')) preserveFoliageCoverage(texture, coastalAlphaCutoff(kind))
  textures.set(kind, texture)
  return texture
}

type Point = [number, number]

function line(ctx: CanvasRenderingContext2D, a: Point, b: Point, width: number, color: string) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(...a)
  ctx.lineTo(...b)
  ctx.stroke()
}

/** A leaf blade with a curved margin, shaded midrib and slightly asymmetrical tip. */
function blade(ctx: CanvasRenderingContext2D, base: Point, tip: Point, width: number, color: string, vein: string, bend = 0) {
  const dx = tip[0] - base[0], dy = tip[1] - base[1]
  const length = Math.hypot(dx, dy)
  const nx = -dy / length, ny = dx / length
  const point = (t: number, w: number): Point => [base[0] + dx * t + nx * w, base[1] + dy * t + ny * w]
  const left = point(0.32, width + bend * 0.2), leftTip = point(0.83, width * 0.63 + bend * 0.6)
  const right = point(0.32, -width * 0.66 + bend * 0.20), rightTip = point(0.82, -width * 0.75 + bend * 0.56)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(...base)
  ctx.bezierCurveTo(...left, ...leftTip, ...tip)
  ctx.bezierCurveTo(...rightTip, ...right, ...base)
  ctx.fill()
  ctx.strokeStyle = vein
  ctx.lineWidth = Math.min(1.15, width * 0.21)
  ctx.beginPath()
  ctx.moveTo(...base)
  ctx.quadraticCurveTo(...point(0.48, bend / 2), ...point(0.91, bend * 0.14))
  ctx.stroke()
}

function fan(ctx: CanvasRenderingContext2D, dead: boolean) {
  const random = mulberry(dead ? 571 : 353)
  const center: Point = [256, 279]
  const shades = dead ? ['#a58859', '#b79a68', '#8d734a', '#b0986d', '#8e7756'] : ['#516533', '#718243', '#647641', '#7b8c50', '#485f2f']
  const accent = dead ? '#d7b98770' : '#c0cf785c'
  const gradient = ctx.createLinearGradient(247, 0, 265, 0)
  gradient.addColorStop(0, dead ? '#665138' : '#475632')
  gradient.addColorStop(0.47, dead ? '#bd9b68' : '#969b5a')
  gradient.addColorStop(1, dead ? '#866647' : '#536e40')
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.moveTo(248, 506)
  ctx.quadraticCurveTo(256, 370, 246, 270)
  ctx.lineTo(264, 268)
  ctx.quadraticCurveTo(262, 404, 261, 506)
  ctx.fill()
  const rays = dead ? 34 : 48
  for (let i = 0; i < rays; i++) {
    const t = i / (rays - 1)
    const angle = (t - 0.5) * (dead ? 2.81 : 3.16)
    const span = (0.89 + random() * 0.1) * (1 - Math.abs(t - 0.5) * 0.13)
    const tip: Point = [256 + Math.sin(angle) * 239 * span, 279 - Math.cos(angle) * 269 * span]
    const width = (dead ? 6 : 7.2) + random() * 2
    blade(ctx, center, tip, width, shades[Math.floor(random() * shades.length)], accent, (t - 0.5) * (dead ? 16 : 7))
  }
  // Filled basal folds taper into individually cut fingers at the rim.
  ctx.fillStyle = dead ? '#978155' : '#5c7040'
  ctx.beginPath()
  ctx.moveTo(...center)
  ctx.ellipse(256, 272, dead ? 72 : 102, 88, 0, Math.PI, Math.PI * 2)
  ctx.closePath()
  ctx.fill()
  for (let i = 0; i < 17; i++) {
    const a = (i / 16 - 0.5) * Math.PI
    line(ctx, center, [256 + Math.sin(a) * 103, 275 - Math.cos(a) * 96], 0.7, accent)
  }
}

function feather(ctx: CanvasRenderingContext2D) {
  const random = mulberry(361)
  const colors = ['#485f33', '#61783e', '#526b32', '#6f8649', '#7a8c48']
  ctx.fillStyle = '#82965c'
  ctx.beginPath()
  ctx.moveTo(250, 506)
  ctx.lineTo(256, 7)
  ctx.lineTo(262, 506)
  ctx.fill()
  for (let i = 0; i < 31; i++) {
    const t = 0.13 + 0.83 * i / 30
    const span = (0.20 + 0.80 * Math.sin(Math.PI * t) ** 0.83) * (0.89 + random() * 0.11)
    for (const side of [-1, 1]) {
      const y = 498 - t * 472 + (side === 1 ? 2.4 : 0)
      const tip: Point = [256 + side * 234 * span, y - (13 + 38 * span)]
      blade(ctx, [256, y], tip, (7 + random() * 3) * (1 - t * 0.32),
        colors[Math.floor(random() * colors.length)], '#c3ca875d', side * (2 + 7 * span))
    }
  }
}

function bark(ctx: CanvasRenderingContext2D, width: number, height: number, king: boolean) {
  const random = mulberry(king ? 131 : 171)
  ctx.fillStyle = king ? '#989488' : '#837669'
  ctx.fillRect(0, 0, width, height)
  const shaft = king ? 130 : 0
  // Grain and scars are in trunk-height coordinates. Scars meander all the way around a ring.
  for (let i = 0; i < 4800; i++) {
    const x = random() * width, y = shaft + random() * (height - shaft)
    ctx.fillStyle = random() > 0.5 ? '#332c2218' : '#e9e1c91e'
    ctx.fillRect(x, y, 0.35 + random() * 1.7, 1 + random() * (king ? 5 : 13))
  }
  for (let y = shaft + 7; y < height; y += (king ? 13 : 7) + random() * (king ? 9 : 10)) {
    const amplitude = 0.8 + random() * (king ? 1.3 : 3.8)
    const phase = random() * Math.PI * 2
    for (const [offset, color, thickness] of [[0, '#443b32a8', king ? 1.9 : 2.5], [2, '#ded0b48a', 1.25]] as const) {
      ctx.beginPath()
      for (let x = 0; x <= width; x += 4) {
        const py = y + offset + amplitude * Math.sin(x / width * Math.PI * 4 + phase)
        if (x === 0) ctx.moveTo(x, py)
        else ctx.lineTo(x, py)
      }
      ctx.strokeStyle = color
      ctx.lineWidth = thickness
      ctx.stroke()
    }
    if (!king) for (let x = random() * 13; x < width; x += 10 + random() * 14) {
      line(ctx, [x, y + 1], [x + 2, y + 3 + random() * 4], 1.35, '#4c3e31a2')
    }
  }
  if (king) {
    const color = ctx.createLinearGradient(0, 0, 0, shaft + 2)
    color.addColorStop(0, '#718747')
    color.addColorStop(0.28, '#52763e')
    color.addColorStop(0.9, '#829361')
    color.addColorStop(1, '#b1a97f')
    ctx.fillStyle = color
    ctx.fillRect(0, 0, width, shaft)
    for (let i = 0; i < 140; i++) {
      const x = random() * width
      line(ctx, [x, 0], [x + random() * 3, shaft], 0.8 + random() * 1.4, '#dce3ae1b')
    }
  }
}

function sprayAtlas(ctx: CanvasRenderingContext2D, kind: 'scrub' | 'lavender' | 'rosemary') {
  const random = mulberry(kind === 'scrub' ? 854 : kind === 'lavender' ? 917 : 836)
  const palettes = kind === 'scrub'
    ? [['#536657', '#64786a', '#6e8277', '#50675b', '#839281'], ['#414f38', '#536648', '#627654', '#738261', '#53684b']]
    : kind === 'lavender'
      ? [['#849072', '#9ba284', '#788873', '#89968a'], ['#798967', '#9ca587', '#667c64', '#a0ab91']]
      : [['#4d6445', '#6c8058', '#607552', '#8a9977'], ['#4d663e', '#6e825a', '#879575', '#60734e']]

  for (let tile = 0; tile < 2; tile++) {
    ctx.save()
    ctx.translate(tile * 256, 0)
    const colors = palettes[tile]
    const roots: Point = [128, 492]
    const needle = kind !== 'scrub' || tile === 0
    const bloom = kind === 'lavender' || kind === 'rosemary' && tile === 1
    const shoots = kind === 'scrub' ? 18 : 9
    for (let shoot = 0; shoot < shoots; shoot++) {
      const fraction = shoot / (shoots - 1)
      const base: Point = [128 + (fraction - 0.5) * (kind === 'scrub' ? 120 : 22), 374 + random() * 110]
      const tip: Point = [30 + 194 * fraction, bloom ? 60 + random() * 141 : 35 + random() * 142 + Math.abs(fraction - 0.5) * 112]
      line(ctx, roots, base, kind === 'scrub' ? 1.6 : 3.4, '#6a6350')
      line(ctx, base, tip, 2.2, '#777852')
      const dx = tip[0] - base[0], dy = tip[1] - base[1]
      const stations = 8 + Math.floor(random() * 5)
      for (let i = 1; i <= stations; i++) {
        const t = i / (stations + 0.4)
        const anchor: Point = [base[0] + dx * t, base[1] + dy * t]
        const span = (9 + random() * 21) * (1.16 - t * 0.47)
        for (const side of [-1, 1]) {
          const end: Point = [anchor[0] + side * span + dx * 0.072, anchor[1] - (6 + random() * 18)]
          const color = colors[Math.floor(random() * colors.length)]
          blade(ctx, anchor, end, needle ? 2.2 + random() * 2.9 : 4 + random() * 5.8, color, '#d3d7ac85', side * 2)
          if (kind === 'scrub' && tile === 0) {
            // Small divided tips read as sagebrush foliage rather than broad tree leaves.
            const join: Point = [(anchor[0] + end[0]) * 0.5, (anchor[1] + end[1]) * 0.5]
            blade(ctx, join, [end[0] - side * 3, end[1] - 7], 2, color, '#c0ca9b5c')
          }
        }
      }
      if (bloom) {
        const flower = kind === 'lavender' ? ['#645285', '#866aa3', '#9e84b5', '#7d659a'] : ['#9e99b6', '#c0bfce', '#8d90af']
        const height = kind === 'lavender' ? 58 + random() * 33 : 14 + random() * 24
        line(ctx, tip, [tip[0] + dx * 0.06, tip[1] - height], 1.8, '#85876a')
        for (let i = 0; i < (kind === 'lavender' ? 31 : 12); i++) {
          const t = random()
          const x = tip[0] + dx * 0.06 * t + (random() - 0.5) * (16 - 8 * t)
          const y = tip[1] - t * height
          ctx.fillStyle = flower[Math.floor(random() * flower.length)]
          ctx.beginPath()
          ctx.ellipse(x, y, 2.2 + random() * 1.8, 2.1 + random() * 2.3, -0.34, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
    ctx.restore()
  }
}
