// Original artwork and tileable PBR finishes for the offline decor pack.
import sharp from 'sharp'

const PI = Math.PI, TAU = PI * 2
const clamp = (n) => Math.max(0, Math.min(255, n))
const rgb = (hex) => hex.match(/../g).map((part) => parseInt(part, 16))
function hash(x, y) {
  const bits = Math.imul(x + 389, 374761393) + Math.imul(y + 101, 668265263)
  return ((Math.imul(bits ^ (bits >>> 13), 1274126177) >>> 0) % 65536) / 65535
}

function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y)
  const smooth = (t) => t * t * (3 - 2 * t)
  const u = smooth(x - i), v = smooth(y - j)
  const mix = (a, b, t) => a + (b - a) * t
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) - 0.5
}

function textile(kind, s, x, y) {
  const loops = kind === 'shag' ? 156 : kind === 'jute' ? 100 : 146
  const u = x / s, v = y / s
  const warp = Math.cos(TAU * loops * u)
  const weft = Math.cos(TAU * loops * v * 0.8)
  const cross = Math.cos(TAU * (loops / 2 * u + 0.4 * loops * v))
  const grain = hash((x + s) % s, (y + s) % s) - 0.5
  if (kind === 'shag') return 0.65 * grain + 0.35 * warp * weft + 0.25 * cross
  if (kind === 'rattan') {
    const a = Math.cos(TAU * u * 37), b = Math.cos(TAU * v * 43)
    const warpFloat = Math.cos(PI * u * 37) * Math.cos(PI * v * 43)
    return 0.60 * Math.max(a + 0.32 * warpFloat, b - 0.32 * warpFloat) + 0.12 * grain
  }
  if (kind === 'jute') return 0.4 * warp + 0.32 * weft + 0.26 * cross + 0.24 * grain
  return 0.34 * warp + 0.29 * weft + 0.21 * cross + 0.20 * grain
}

function mineral(kind, s, x, y) {
  const u = x / s, v = y / s
  const grain = hash((x + s) % s, (y + s) % s) - 0.5
  const tide = Math.sin(TAU * (3 * u + 8 * v) + Math.sin(TAU * u * 2)) * Math.sin(TAU * (4 * u - v))
  if (kind === 'oak') return 0.38 * Math.sin(TAU * 37 * u + 1.5 * Math.sin(TAU * v) + Math.sin(TAU * 5 * u)) + 0.3 * tide + grain * 0.15
  if (kind === 'ceramic') return 0.24 * tide + grain * 0.7
  return 0.66 * noise(u * 12, v * 15) + 0.38 * noise(u * 33, v * 55) + 0.38 * grain
}

function rugColor(kind, u, v) {
  const d = Math.min(u, 1 - u, v * 1.23, (1 - v) * 1.23)
  if (kind === 'shag') return rgb('c7b9a5')
  if (kind === 'jute') return rgb(d < 0.023 ? 'ad8759' : 'b99b72')
  if (kind === 'flat' || kind === 'stripe') {
    if (d < 0.013) return rgb('b2a18c')
    const edge = Math.min(v, 1 - v)
    if (kind === 'stripe' && ((edge > 0.04 && edge < 0.071) || (edge > 0.086 && edge < 0.097))) return rgb('79858a')
    return rgb(kind === 'stripe' ? 'd3c7b2' : 'c5b398')
  }
  const wine = kind === 'persian'
  const colors = (wine ? ['9c6959', '534845', 'd3b18e', 'b87f69', '706f67'] :
    ['9a9986', '525d58', 'd1c5a8', 'adaa90', '68736b']).map(rgb)
  if (d < 0.013) return colors[1]
  if (d < 0.02 || (d > 0.09 && d < 0.104)) return colors[2]
  if (d < 0.09) {
    const side = Math.min(u, 1 - u) < v * 1.23 && Math.min(u, 1 - u) < (1 - v) * 1.23
    const r = ((side ? v * 15 : u * 12) % 1) - 0.5
    const cross = Math.abs(r) + 13 * Math.abs(d - 0.055)
    return cross < 0.25 ? colors[3] : cross < 0.42 ? colors[2] : colors[1]
  }
  const x = Math.abs(u - 0.5)
  const y = Math.min(Math.abs(v - 0.5), 1.33 * Math.abs(v - 0.24), 1.33 * Math.abs(v - 0.76))
  const diamond = x + 1.65 * y + 0.014 * Math.cos(TAU * 20 * (x - y))
  if (diamond < 0.068) return colors[2]
  if (diamond < 0.109) return colors[1]
  if (diamond < 0.14) return colors[3]
  if (diamond < 0.155) return colors[2]
  if (diamond < 0.19) return colors[4]
  const motif = Math.abs((u * 17 % 1) - 0.5) + Math.abs((v * 22 % 1) - 0.5)
  return motif < 0.10 ? colors[4] : motif < 0.18 ? colors[3] : colors[0]
}

const finishCache = new Map()
export function finishMaps(kind, s) {
  const key = kind + s
  if (finishCache.has(key)) return finishCache.get(key)
  const [family, variant] = kind.split(':')
  const cloth = family === 'cloth' || family === 'rug'
  const profile = (x, y) => cloth ? textile(variant, s, x, y) : mineral(variant, s, x, y)
  const roughness = cloth ? 227 : variant === 'ceramic' ? 146 : 194
  const albedo = Buffer.alloc(s * s * 3)
  const normal = Buffer.alloc(s * s * 3)
  const arm = Buffer.alloc(s * s * 3)
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 3
      const h = profile(x, y)
      const base = family === 'rug' ? rugColor(variant, x / s, y / s) : [236, 236, 236]
      const dye = family === 'rug' ? 17 * noise(x / 26, y / 4) + 12 * noise(x / 86, y / 59) : 0
      const change = h * (variant === 'rattan' ? 34 : 19) + (hash(x, y) - 0.5) * 7 + dye
      for (let c = 0; c < 3; c++) albedo[i + c] = clamp(base[c] + change)
      const dx = (profile(x + 1, y) - profile(x - 1, y)) * 0.24
      const dy = (profile(x, y - 1) - profile(x, y + 1)) * 0.24
      const inv = 1 / Math.hypot(dx, dy, 1)
      normal[i] = clamp(127.5 + 127.5 * dx * inv)
      normal[i + 1] = clamp(127.5 + 127.5 * dy * inv)
      normal[i + 2] = 127.5 + 127.5 * inv
      arm[i] = 251
      arm[i + 1] = clamp(roughness + 12 * h)
      arm[i + 2] = 0
    }
  }
  const result = Promise.all([albedo, normal, arm].map((pixels, index) =>
    sharp(pixels, { raw: { width: s, height: s, channels: 3 } })
      .webp({ quality: index === 1 ? 86 : 78 }).toBuffer()))
  finishCache.set(key, result)
  return result
}

// Paths are authored in normalized print coordinates; texture grain follows the paint.
const prints = {
  tide: {
    label: 'Low Tide', background: '#e8ded0',
    design: `<path fill="#b8c0bb" d="M0 49Q35 41 61 49T120 39V82H0Z"/>
      <path fill="#5c747b" d="M0 61Q30 53 54 62T120 49V85H0Z"/>
      <path fill="#90a39c" d="M0 73Q25 60 55 68T120 59V100H0Z"/>
      <path fill="#c3ab90" d="M0 83Q27 71 49 77T120 73V100H0Z"/>
      <path fill="none" stroke="#eee4d3" stroke-width="1.6" d="M-5 71Q25 60 55 67T124 58M-6 83Q28 69 52 77T121 71"/>`,
  },
  mesa: {
    label: 'Mesa Shadow', background: '#e0cdb4',
    design: `<circle cx="86" cy="28" r="11" fill="#dbab7b"/>
      <path fill="#bb896f" d="M0 59L20 49H38L52 39H73L79 43L105 48L120 62V100H0Z"/>
      <path fill="#936358" d="M0 73L16 62L39 58L59 74L80 64L120 60V100H0Z"/>
      <path fill="#b97f62" d="M0 81L26 77L53 83L92 73L120 80V100H0Z"/>
      <path fill="#62564a" d="M0 95L44 84L78 92L120 86V100H0Z"/>`,
  },
  ridge: {
    label: 'Ridge at Dusk', background: '#c9bfac',
    design: `<path fill="#9a9b91" d="M0 61L22 42L30 44L53 21L64 32L72 38L84 56L108 35L120 43V100H0Z"/>
      <path fill="#ded7c7" d="M40 34L53 21L64 32L72 38L64 36L59 40L54 31L46 39Z"/>
      <path fill="#676b62" d="M0 68L19 60L31 69L58 58L79 73L104 57L120 64V100H0Z"/>
      <path fill="#454c45" d="M0 89L22 76L54 79L76 88L101 76L120 79V100H0Z"/>`,
  },
  earth: {
    label: 'Three Earths', background: '#ddd1be',
    design: `<path fill="#73574c" d="M13 22Q38 15 59 22Q81 39 65 62Q56 68 19 70Q21 45 13 22Z"/>
      <path fill="#b1755e" d="M43 48Q74 32 99 41Q116 61 102 77L50 85Q34 71 43 48Z"/>
      <path fill="#bfa689" d="M16 81Q64 63 100 75L92 88L19 92Z"/>
      <path stroke="#4b443a" fill="none" stroke-width="1.2" d="M32 60Q55 24 89 26M31 65Q53 43 92 44"/>`,
  },
  field: {
    label: 'The Fallow Field', background: '#e1d6bd',
    design: `<path fill="#98997b" d="M0 46Q23 33 45 43Q73 51 120 37V100H0Z"/>
      <path fill="#6b7358" d="M0 60Q28 48 62 54T120 47V100H0Z"/>
      <path fill="#b9a271" d="M0 79Q22 67 53 68T120 61V100H0Z"/>
      <path fill="#8e7756" d="M0 93Q27 80 52 80T120 74V100H0Z"/>
      <path fill="#c5aa78" d="M40 100Q48 91 78 78Q69 85 61 100Z"/>`,
  },
  forms: {
    label: 'Figure and Interval', background: '#e5ded0',
    design: `<path fill="#a4a588" d="M19 76V42A25 25 0 0 1 69 42V76Z"/>
      <path fill="#d3b393" d="M56 81V53A21 21 0 0 1 98 53V81Z"/>
      <path fill="#6c7770" d="M52 76V53A21 21 0 0 1 68 33V76Z"/>
      <path stroke="#69584b" stroke-width="1.05" fill="none" d="M15 83H105M104 69V32"/>`,
  },
  study: {
    label: 'Red Form Study', background: '#e6d8c4',
    design: `<path fill="#a04b40" d="M26 22H95L91 79L31 75Z"/><circle cx="41" cy="35" r="8" fill="#e4bf88"/>`,
  },
}
export const printNames = Object.fromEntries(Object.entries(prints).map(([key, value]) => [key, value.label]))

export async function illustration(key, w, h) {
  const print = prints[key] ?? {
    background: '#b7a889',
    design: `<path fill="#5b6659" d="M0 62L43 32L70 47L120 28V100H0Z"/>
      <path fill="#c9a280" d="M0 89L48 66L120 70V100H0Z"/>
      <text x="11" y="25" font-size="12" fill="#332f2b" font-family="serif" letter-spacing="2">FIELD NOTES</text>
      <text x="12" y="34" font-size="3" fill="#433d35" font-family="sans-serif" letter-spacing="0.9">LANDSCAPE AND MATERIAL</text>`,
  }
  const markup = `<svg width="${w}" height="${h}" viewBox="0 0 120 100" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="120" height="100" fill="${print.background}"/>${print.design}</svg>`
  const pixels = await sharp(Buffer.from(markup)).removeAlpha().raw().toBuffer()
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const grit = 22 * (hash(x, y) - 0.5) + 9 * noise(x / 16, y / 11) + 6 * noise(x / 34, y / 23)
      const index = (y * w + x) * 3
      for (let channel = 0; channel < 3; channel++) pixels[index + channel] = clamp(pixels[index + channel] + grit)
    }
  }
  return sharp(pixels, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 83 }).toBuffer()
}

export async function foliage(kind, size) {
  const pixels = Buffer.alloc(size * size * 3)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size
      const edge = Math.abs(2 * u - 1)
      const margin = edge > 0.91
      const pigment = kind === 'snake' ? (margin ? [229, 226, 163] : [195, 211, 183]) : [208, 221, 190]
      const pattern = kind === 'snake' ?
        (margin ? 0 : 26 * Math.sin(v * 72 + Math.cos(13 * u) + 0.4 * Math.sin(v * 28))) :
        22 * Math.pow(Math.max(0, Math.cos(TAU * (7.5 * v + 0.65 * edge ** 0.83))), 17) +
        14 * Math.exp(-edge * 45) + 24 * noise(u * 12, v * 9)
      const variation = 9 * (hash(x, y) - 0.5) + pattern
      const index = (y * size + x) * 3
      for (let c = 0; c < 3; c++) pixels[index + c] = clamp(pigment[c] + variation)
    }
  }
  return sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 84 }).toBuffer()
}
