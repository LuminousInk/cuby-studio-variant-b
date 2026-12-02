import { HOME_ORDER } from '../model/homes'
import catalog from './presentationCatalog.json'
import type { ViewSpec } from '../model/spec'

export interface PhotoPose { yaw: number; pitch: number; fov: number }

export function viewPose(view: ViewSpec): PhotoPose {
  const [x, y, z] = view.target.map((value, i) => value - view.pos[i])
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)), fov: view.fov ?? 64 }
}

export function viewFromPose(view: ViewSpec, { yaw, pitch, fov }: PhotoPose, pos = view.pos): ViewSpec {
  const distance = Math.hypot(...view.target.map((value, i) => value - view.pos[i]))
  const horizontal = distance * Math.cos(pitch)
  return { ...view, fov, target: [pos[0] - horizontal * Math.sin(yaw), pos[1] + distance * Math.sin(pitch), pos[2] - horizontal * Math.cos(yaw)] }
}

export interface PhotoStation { view: ViewSpec; src: string; blur?: string }

export const presentationEntry = (id: string) => catalog[id as keyof typeof catalog]
export const imageUrl = (homeId: string, kind: 'pano' | 'still', viewId: string) =>
  `./assets/presentation/${homeId}-${kind}-${viewId}.webp`

declare const __CUBY_PHOTO_TOURS__: string[]
export const hasPhotoTour = (id: string) => {
  const entry = presentationEntry(id)
  return Boolean(entry && (__CUBY_PHOTO_TOURS__.includes(id) || entry.stops.length))
}

const exteriorNames: Record<string, string> = {
  'woodland-modern': 'Terrace', aspen: 'Walk-out', 'modern-farmhouse': 'Golden Hour',
  ...(import.meta.env.CUBY_PUBLIC === '1' ? {} : { 'la-rebuild': 'Street View' }),
  'desert-694': 'Front', 'desert-1118': 'Terrace',
}

export const presentationHomes = HOME_ORDER.flatMap(({ id, name }) => {
  const entry = presentationEntry(id)
  if (!entry) return []
  const shot = (viewId: string, label: string, category: 'Exteriors' | 'Interiors') =>
    ({ id: `${id}/${viewId}`, homeId: id, homeName: name, label, category, src: imageUrl(id, 'still', viewId) })
  return [{ id, name, shots: [shot(entry.exterior, exteriorNames[id], 'Exteriors'),
    ...('interior' in entry ? [shot(entry.interior, 'Great Room', 'Interiors')] : [])] }]
})

export type RenderShot = (typeof presentationHomes)[number]['shots'][number]
