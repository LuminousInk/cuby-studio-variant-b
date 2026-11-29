import { HOMES } from '../model/homes'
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

const findEntry = (id: string) => catalog[id as keyof typeof catalog]
const imageUrl = (homeId: string, kind: 'pano' | 'still', viewId: string) =>
  `./assets/presentation/${homeId}-${kind}-${viewId}.webp`

export const presentationHomes = HOMES.flatMap((home) => {
  const entry = findEntry(home.id)
  if (!entry) return []
  const views = (ids: string[]) => ids.flatMap((id) => home.views.find((view) => view.id === id) ?? [])
  return [{ id: home.id, name: home.name,
    shots: views([entry.exterior, ...('interior' in entry ? [entry.interior] : [])]).map((view) => ({
      id: `${home.id}/${view.id}`, homeId: home.id, homeName: home.name, label: view.name,
      category: view.mode === 'walk' ? 'Interiors' as const : 'Exteriors' as const,
      src: imageUrl(home.id, 'still', view.id),
    })),
    stops: views(entry.stops).map((view) => ({ view, src: imageUrl(home.id, 'pano', view.id) })),
  }]
})

export const hasPhotoTour = (id: string) => presentationHomes.some((home) => home.id === id && home.stops.length > 1)
export type PresentationHome = (typeof presentationHomes)[number]
export type RenderShot = PresentationHome['shots'][number]
