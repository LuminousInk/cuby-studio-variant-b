export type Oklch = { l: number; c: number; h: number }
type Rgb = [number, number, number]
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const turn = Math.PI / 180
export const wrapHue = (h: number) => ((h % 360) + 360) % 360

function rgbLinear({ l, c, h }: Oklch): Rgb {
  const a = c * Math.cos(h * turn), b = c * Math.sin(h * turn)
  const x = (l + .3963377774 * a + .2158037573 * b) ** 3
  const y = (l - .1055613458 * a - .0638541728 * b) ** 3
  const z = (l - .0894841775 * a - 1.2914855480 * b) ** 3
  return [
    +4.0767416621 * x - 3.3077115913 * y + .2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - .3413193965 * z,
    -.0041960863 * x - .7034186147 * y + 1.7076147010 * z,
  ]
}

const inGamut = (channels: Rgb) => channels.every((v) => v >= -1e-6 && v <= 1 + 1e-6)

export function gamutMap({ l, c, h }: Oklch): Oklch {
  l = clamp(l)
  h = wrapHue(h)
  c = Math.max(0, c)
  if (inGamut(rgbLinear({ l, c, h }))) return { l, c, h }
  let low = 0, high = c
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2
    if (inGamut(rgbLinear({ l, c: mid, h }))) low = mid
    else high = mid
  }
  return { l, c: low, h }
}

export function toRgb(color: Oklch): Rgb {
  return rgbLinear(gamutMap(color)).map((v) => {
    const encoded = v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055
    return Math.round(clamp(encoded) * 255)
  }) as Rgb
}

export function toHex(color: Oklch): string {
  return '#' + toRgb(color).map((channel) => channel.toString(16).padStart(2, '0')).join('')
}

export function fromHex(hex: string): Oklch {
  const channels = hex.replace(/^#/, '').match(/.{2}/g) ?? ['80', '80', '80']
  const [r, g, b] = channels.map((channel) => {
    const v = Number.parseInt(channel, 16) / 255
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
  })
  const x = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b)
  const y = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b)
  const z = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b)
  const l = .2104542553 * x + .7936177850 * y - .0040720468 * z
  const a = 1.9779984951 * x - 2.4285922050 * y + .4505937099 * z
  const opponent = .0259040371 * x + .7827717662 * y - .8086757660 * z
  const c = Math.hypot(a, opponent)
  return { l, c, h: c < .00001 ? 0 : wrapHue(Math.atan2(opponent, a) / turn) }
}

function innerCap(l: number) {
  const pale = clamp((l - .73) / .25)
  return .045 * (1 - .52 * pale * pale * (3 - 2 * pale))
}

function ringChroma(l: number) {
  return .081 * Math.max(0, 1 - Math.abs(l - .49) / .49)
}

export function chromaAt(radius: number, lightness: number): number {
  const r = clamp(radius)
  const cap = innerCap(lightness)
  if (r <= .88) return cap * (r / .88) ** 2.8
  return cap + ringChroma(lightness) * ((r - .88) / .12) ** 1.4
}

export function radiusAt(color: Oklch): number {
  const cap = innerCap(color.l)
  if (color.c <= cap) return .88 * (color.c / cap) ** (1 / 2.8)
  return Math.min(1, .88 + .12 * ((color.c - cap) / ringChroma(color.l)) ** (1 / 1.4))
}

export const COLLECTIONS = ['Warm whites', 'Greiges', 'Earth', 'Deep and moody', 'Coastal'] as const
export type Collection = typeof COLLECTIONS[number]
const chips: readonly [string, string, Collection][] = [
  ['Bone', '#eee9de', 'Warm whites'], ['Chalk', '#f4f0e6', 'Warm whites'], ['Oat', '#e1d5bd', 'Warm whites'],
  ['Parchment', '#e9ddc7', 'Warm whites'], ['Limestone', '#dcd8cb', 'Warm whites'],
  ['Travertine', '#d4c2a9', 'Greiges'], ['Greige', '#b2a89b', 'Greiges'], ['Mushroom', '#a3968b', 'Greiges'],
  ['Putty', '#bcb5aa', 'Greiges'], ['River Stone', '#918a7d', 'Greiges'],
  ['Clay', '#b68673', 'Earth'], ['Terracotta', '#a3644d', 'Earth'], ['Camel', '#ab8963', 'Earth'],
  ['Saddle', '#815c43', 'Earth'], ['Moss', '#747459', 'Earth'], ['Olive', '#666541', 'Earth'],
  ['Charcoal', '#41423d', 'Deep and moody'], ['Forest', '#354638', 'Deep and moody'],
  ['Ink', '#303b50', 'Deep and moody'], ['Aubergine', '#534154', 'Deep and moody'],
  ['Oxblood', '#622f39', 'Deep and moody'], ['Espresso', '#47392f', 'Deep and moody'],
  ['Sea Glass', '#aabbb1', 'Coastal'], ['Sage', '#a1aa93', 'Coastal'], ['Slate', '#687884', 'Coastal'],
  ['Driftwood', '#a99e90', 'Coastal'], ['Fog', '#bec4c3', 'Coastal'], ['Tidepool', '#546e6a', 'Coastal'],
]
export const DESIGNER_CHIPS = chips.map(([name, hex, collection]) => ({ name, hex, collection, color: fromHex(hex) }))

export function nearestChip(color: Oklch, collection?: Collection) {
  const a = color.c * Math.cos(color.h * turn), b = color.c * Math.sin(color.h * turn)
  let nearest: typeof DESIGNER_CHIPS[number] | undefined
  let distance = Infinity
  for (const chip of DESIGNER_CHIPS) {
    if (collection && collection !== chip.collection) continue
    const ch = chip.color
    const next = (.55 * (color.l - ch.l)) ** 2 + (a - ch.c * Math.cos(ch.h * turn)) ** 2 + (b - ch.c * Math.sin(ch.h * turn)) ** 2
    if (next < distance) { nearest = chip; distance = next }
  }
  return nearest!
}
