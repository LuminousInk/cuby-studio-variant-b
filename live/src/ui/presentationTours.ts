import { loadAuthoredHome } from '../model/homes'
import type { ViewSpec } from '../model/spec'
import { imageUrl, presentationEntry } from './presentationData'
import type { PhotoStation } from './presentationData'

interface BakedTour {
  complete: boolean
  stations: Array<{ id: string; view: ViewSpec; blur: string }>
}

declare const __CUBY_PANORAMAS__: Record<string, BakedTour | undefined>

export async function loadPhotoStations(homeId: string): Promise<PhotoStation[]> {
  const baked = __CUBY_PANORAMAS__[homeId]
  const stops: PhotoStation[] = (baked?.stations ?? []).map(({ id, view, blur }) => ({
    view, src: `./assets/panos/${homeId}/${id}.webp`, blur: `data:image/webp;base64,${blur}`,
  }))
  const legacy = baked?.complete ? [] : presentationEntry(homeId)?.stops.filter((id) => !baked?.stations.some((station) => station.id === id))
  if (legacy?.length) {
    const home = await loadAuthoredHome(homeId)
    for (const id of legacy) {
      const view = home.views.find((view) => view.id === id)
      if (view) stops.push({ view, src: imageUrl(homeId, 'pano', id) })
    }
  }
  return stops
}
