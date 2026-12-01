import type { HomeSpec, HotspotSpec, V3, ViewSpec } from './spec'

export const HOTSPOT_KINDS = ['info', 'photo', 'link', 'view'] as const
export const MAX_HOTSPOT_DISTANCE = 25

export function hotspotImage(value?: string): string | undefined {
  if (!value) return
  if (/^data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(value)) return value
  const path = value.replace(/^\.?\//, '')
  if (/^assets\/(?:[\w-]+\/)*[\w.-]+\.(?:png|jpe?g|webp|gif|avif)$/i.test(path)) return './' + path
}

export function hotspotLink(value?: string): string | undefined {
  try {
    const url = new URL(value ?? '')
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  } catch { /* Imported links can be incomplete. */ }
}

function vector(value: unknown): value is V3 {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)
}

export function readHotspotView(value: unknown): ViewSpec | undefined {
  if (!value || typeof value !== 'object') return
  const v = value as Partial<ViewSpec>
  if (typeof v.id !== 'string' || typeof v.name !== 'string' || !vector(v.pos) || !vector(v.target) ||
      (v.mode !== 'orbit' && v.mode !== 'walk' && v.mode !== 'plan')) return
  const portrait = v.portrait && vector(v.portrait.pos) && vector(v.portrait.target) ? v.portrait : undefined
  const lens = (view: Pick<ViewSpec, 'fov' | 'lensShift' | 'eyeHeight'> & { horizontalFov?: number }) => ({
    ...(Number.isFinite(view.fov) && { fov: view.fov }),
    ...(Number.isFinite(view.lensShift) && { lensShift: view.lensShift }),
    ...(Number.isFinite(view.eyeHeight) && { eyeHeight: view.eyeHeight }),
    ...(Number.isFinite(view.horizontalFov) && { horizontalFov: view.horizontalFov }),
  })
  return { id: v.id, name: v.name, mode: v.mode, pos: v.pos, target: v.target, ...lens(v),
    ...(v.fitHouseInPortrait === true && { fitHouseInPortrait: true }),
    ...(portrait && { portrait: { pos: portrait.pos, target: portrait.target, ...lens(portrait) } }) }
}

export function readHotspots(input: unknown, levels: HomeSpec['levels']): HotspotSpec[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  return input.flatMap((value): HotspotSpec[] => {
    if (!value || typeof value !== 'object') return []
    const h = value as Partial<HotspotSpec>
    const level = levels.find(({ id }) => id === h.level)
    if (!level || typeof h.id !== 'string' || !h.id || seen.has(h.id) || !h.kind || !HOTSPOT_KINDS.includes(h.kind) ||
        !vector(h.position) || typeof h.title !== 'string' || typeof h.body !== 'string') return []
    seen.add(h.id)
    const image = typeof h.image === 'string' && hotspotImage(h.image) ? h.image : undefined
    const link = typeof h.link === 'string' && hotspotLink(h.link) ? h.link : undefined
    return [{ id: h.id, level: level.id, position: h.position, kind: h.kind, title: h.title, body: h.body,
      ...(level.rooms.some(({ id }) => id === h.room) && { room: h.room }),
      ...(image && { image }), ...(link && { link }), ...(typeof h.view === 'string' && { view: h.view }) }]
  })
}

export function hotspotOpacity(distance: number, depth: number, obstruction?: number): number {
  if (distance >= MAX_HOTSPOT_DISTANCE || depth < -1 || depth > 1 || (obstruction !== undefined && obstruction < distance - 0.065)) return 0
  return 1 - 0.65 * Math.max(0, (distance - 12) / (MAX_HOTSPOT_DISTANCE - 12))
}
