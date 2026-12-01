import type { FloorZone, HomeSpec } from './spec'
import type { PaintableFace } from './wallFinish'

export const SURFACE_CATEGORIES = ['wall', 'cladding', 'floor', 'cabinet'] as const
export type SurfaceCategory = typeof SURFACE_CATEGORIES[number]
export type FloorFinishes = Record<string, FloorZone>

export type SurfaceTarget =
  | { category: 'wall'; label: string; face: PaintableFace }
  | { category: 'cladding'; label: string; key: string; value: string; inherited: string }
  | { category: 'floor'; label: string; level: string; room: string }
  | { category: 'cabinet'; label: string; item: string }

export const FLOOR_FINISHES: Record<FloorZone, { label: string; color: string }> = {
  wood: { label: 'Wood', color: '#bb9c78' },
  tile: { label: 'Tile', color: '#d0bea8' },
  stone: { label: 'Stone', color: '#a99178' },
  concrete: { label: 'Concrete', color: '#bdbab3' },
  carpet: { label: 'Carpet', color: '#a0937d' },
  deck: { label: 'Deck boards', color: '#846347' },
}

export function withFloorFinishes(home: HomeSpec, finishes?: FloorFinishes): HomeSpec {
  if (!finishes || !Object.keys(finishes).length) return home
  return { ...home, levels: home.levels.map((level) => ({ ...level, rooms: level.rooms.map((room) => {
    const floor = finishes[JSON.stringify([level.id, room.id])]
    return floor ? { ...room, floor } : room
  }) })) }
}

export function diffFloorFinishes(base: HomeSpec, next: HomeSpec): FloorFinishes | undefined {
  const floors: FloorFinishes = {}
  for (const level of base.levels) {
    const updated = next.levels.find(({ id }) => id === level.id)
    for (const room of level.rooms) {
      const floor = updated?.rooms.find(({ id }) => id === room.id)?.floor
      if (floor && floor !== room.floor) floors[JSON.stringify([level.id, room.id])] = floor
    }
  }
  return Object.keys(floors).length ? floors : undefined
}

export function readFloorFinishes(home: HomeSpec, value: unknown): FloorFinishes | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const source = value as Record<string, unknown>
  const floors: FloorFinishes = {}
  for (const level of home.levels) for (const room of level.rooms) {
    const key = JSON.stringify([level.id, room.id])
    const floor = source[key]
    if (typeof floor === 'string' && Object.hasOwn(FLOOR_FINISHES, floor)) floors[key] = floor as FloorZone
  }
  return Object.keys(floors).length ? floors : undefined
}
