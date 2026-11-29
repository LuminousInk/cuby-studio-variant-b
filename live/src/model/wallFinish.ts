// This order matches the cells in the PBR atlas.
export const WALL_SURFACES = [
  'limewash', 'venetian', 'tadelakt', 'microcement', 'grasscloth', 'slats',
  'flutes', 'board', 'zellige', 'copper', 'brass', 'mirror',
] as const

export type WallSurface = typeof WALL_SURFACES[number] | 'plaster'

export interface WallFinish {
  id: string
  label: string
  surface: WallSurface
  /** Preview color while the atlas loads, and the multiplier for limewash. */
  color: string
  /** UI swatch, a CSS paint */
  swatch: string
  /** metres per repeated texture tile */
  tile: number
  /** normal strength multiplier handed to the shader */
  normal: number
  tilePattern?: 'zellige' | 'terrazzo' | 'stack-bond' | 'subway'
}

/** Fixed order: share codes store these indices, so append only. */
export const WALL_FINISHES: WallFinish[] = [
  { id: 'signature', label: 'Signature plaster', surface: 'plaster', color: '#efebe3', swatch: '#efebe3', tile: 2.0, normal: 0.25 },
  { id: 'limewash-chalk', label: 'Limewash · chalk', surface: 'limewash', color: '#e9e4d8', swatch: '#e9e4d8', tile: 2.0, normal: 0.2 },
  { id: 'limewash-sand', label: 'Limewash · sand', surface: 'limewash', color: '#c9b49a', swatch: '#c9b49a', tile: 2.0, normal: 0.2 },
  { id: 'limewash-sage', label: 'Limewash · sage', surface: 'limewash', color: '#a8b09a', swatch: '#a8b09a', tile: 2.0, normal: 0.2 },
  { id: 'limewash-terracotta', label: 'Limewash · terracotta', surface: 'limewash', color: '#b9785c', swatch: '#b9785c', tile: 2.0, normal: 0.2 },
  { id: 'limewash-ink', label: 'Limewash · ink', surface: 'limewash', color: '#3d4248', swatch: '#3d4248', tile: 2.0, normal: 0.2 },
  { id: 'venetian', label: 'Venetian plaster', surface: 'venetian', color: '#d8cfc0', swatch: 'linear-gradient(135deg,#e2dacb,#c9beab 45%,#ded5c5)', tile: 2.0, normal: 0.35 },
  { id: 'tadelakt', label: 'Tadelakt', surface: 'tadelakt', color: '#cfc6b4', swatch: 'linear-gradient(135deg,#ded6c6,#bdb29c 50%,#d6ccb9)', tile: 2.0, normal: 0.28 },
  { id: 'microcement', label: 'Microcement', surface: 'microcement', color: '#a9a49c', swatch: 'linear-gradient(135deg,#b4afa6,#9a948b)', tile: 2.0, normal: 0.4 },
  { id: 'grasscloth', label: 'Grasscloth', surface: 'grasscloth', color: '#c8b596', swatch: 'repeating-linear-gradient(0deg,#c8b596,#d3c1a2 2px,#bda98a 3px,#c8b596 6px)', tile: 0.9, normal: 0.55 },
  { id: 'oak-slats', label: 'Vertical oak slats', surface: 'slats', color: '#b98a58', swatch: 'repeating-linear-gradient(90deg,#a9763f,#c99a68 6px,#7c5227 8px,#b98a58 12px)', tile: 0.96, normal: 0.8 },
  { id: 'fluted-walnut', label: 'Fluted walnut', surface: 'flutes', color: '#6b4a35', swatch: 'repeating-linear-gradient(90deg,#5c3f2c,#7d5a42 4px,#422a1c 6px,#6b4a35 9px)', tile: 0.72, normal: 0.85 },
  { id: 'wainscot', label: 'Painted wainscoting', surface: 'board', color: '#e7e2d8', swatch: 'linear-gradient(180deg,#efeae0 0 55%,#ded8cb 55% 57%,#e7e2d8 57%)', tile: 0.72, normal: 0.65 },
  { id: 'zellige', label: 'Zellige tile', surface: 'zellige', color: '#7f9f92', swatch: 'repeating-linear-gradient(0deg,transparent 0 7px,#b0b4a4 7px 8px),repeating-linear-gradient(90deg,#8aa89b 0 7px,#b0b4a4 7px 8px)', tile: 0.9, normal: 0.75 },
  { id: 'aged-copper', label: 'Aged copper', surface: 'copper', color: '#6e9a86', swatch: 'linear-gradient(135deg,#7fae98,#557d6b 40%,#8fbfa8 70%,#5e8a76)', tile: 1.2, normal: 0.45 },
  { id: 'brushed-brass', label: 'Brushed brass foil', surface: 'brass', color: '#c9a86a', swatch: 'linear-gradient(135deg,#e0c48c,#b08e4f 40%,#e8d3a2 65%,#a9873f)', tile: 1.2, normal: 0.25 },
  { id: 'antique-mirror', label: 'Antique mirror', surface: 'mirror', color: '#b9c0bd', swatch: 'linear-gradient(135deg,#d5dbd8,#9aa39f 35%,#c8cfcb 55%,#8f9895)', tile: 1.6, normal: 0.18 },
  { id: 'limewash-mushroom', label: 'Limewash · mushroom', surface: 'limewash', color: '#bcae9f', swatch: '#bcae9f', tile: 2, normal: 0.2 },
  { id: 'ivory-zellige', label: 'Ivory zellige', surface: 'zellige', color: '#e4d5bf', swatch: '#e4d5bf', tile: 0.72, normal: 0.8, tilePattern: 'zellige' },
  { id: 'warm-terrazzo', label: 'Warm terrazzo', surface: 'microcement', color: '#baa898', swatch: '#baa898', tile: 0.62, normal: 0.4, tilePattern: 'terrazzo' },
  { id: 'sage-stack-bond', label: 'Sage stack-bond', surface: 'zellige', color: '#778e76', swatch: '#778e76', tile: 0.72, normal: 0.8, tilePattern: 'stack-bond' },
  { id: 'sea-glass-subway', label: 'Sea-glass subway', surface: 'zellige', color: '#a0c2bb', swatch: '#a0c2bb', tile: 0.60, normal: 0.65, tilePattern: 'subway' },
]

export const DEFAULT_WALL_FINISH = 0

export function wallFinish(index: number): WallFinish {
  return WALL_FINISHES[index] ?? WALL_FINISHES[DEFAULT_WALL_FINISH]
}

export interface WallPaint {
  rooms: Record<string, number>
  faces: Record<string, number>
}

export interface PaintableFace {
  id: string
  room: string | null
}

export const wallRoomKey = (level: string, room: string): string => JSON.stringify([level, room])
export const emptyWallPaint = (): WallPaint => ({ rooms: {}, faces: {} })

export function resolveWallFinish(paint: WallPaint, face: PaintableFace): number {
  return paint.faces[face.id] ?? (face.room ? paint.rooms[face.room] : undefined) ?? DEFAULT_WALL_FINISH
}

export function paintWall(paint: WallPaint, face: PaintableFace, finish: number): WallPaint {
  if (resolveWallFinish(paint, face) === finish) return paint
  const faces = { ...paint.faces, [face.id]: finish }
  if (resolveWallFinish({ ...paint, faces: {} }, face) === finish) delete faces[face.id]
  return { ...paint, faces }
}

export function paintRoom(paint: WallPaint, room: string, finish: number, faces: Iterable<PaintableFace> = []): WallPaint {
  const rooms = { ...paint.rooms, [room]: finish }
  if (finish === DEFAULT_WALL_FINISH) delete rooms[room]
  const overrides = { ...paint.faces }
  for (const face of faces) if (face.room === room) delete overrides[face.id]
  if (rooms[room] === paint.rooms[room] && Object.keys(overrides).length === Object.keys(paint.faces).length) return paint
  return { rooms, faces: overrides }
}

/** Optional share-code field. Percent-escape the delimiters, including !. */
export function encodeWallPaint(paint: WallPaint): string {
  return [paint.rooms, paint.faces].map((entries) => Object.keys(entries).sort()
    .map((key) => `${encodeURIComponent(key).replaceAll('!', '%21')}=${entries[key].toString(36)}`).join(','))
    .join(';')
}

export function decodeWallPaint(value: string): WallPaint {
  const [rooms, faces] = value.split(';', 2)
  const parse = (section = '') => Object.fromEntries(section.split(',').flatMap((entry): [string, number][] => {
    const [key, value] = entry.split('=', 2)
    if (!key || !value || !/^[0-9a-z]$/.test(value)) return []
    const finish = Number.parseInt(value, 36)
    if (finish >= WALL_FINISHES.length) return []
    try {
      const id = decodeURIComponent(key)
      if (id.startsWith('[')) return [[id, finish]]
    } catch { /* Ignore malformed fields. */ }
    return []
  }))
  return { rooms: parse(rooms), faces: parse(faces) }
}
