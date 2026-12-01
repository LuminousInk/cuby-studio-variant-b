import { hasLaInteriors } from '../model/homes/laRebuildStyles'
import type { HomeSpec, ViewSpec } from '../model/spec'
import type { Quality } from './quality'

export interface PhotoShot {
  id: string
  label: string
  view?: ViewSpec
}

export interface PhotoSettings {
  longEdge: number
  tiles: number
  depthOfField: boolean
  focusDistance?: number
  filmicGrade?: boolean
}

export function photoProfile(tier: Quality['tier']) {
  switch (tier) {
    case 'low': return { resolutions: [480, 720], longEdge: 480, tiles: 2, samples: 16, bounces: 4, radius: 32, textureBudget: 96 }
    case 'medium': return { resolutions: [480, 720, 1080], longEdge: 720, tiles: 3, samples: 32, bounces: 5, radius: 42, textureBudget: 144 }
    case 'high': return { resolutions: [720, 1080, 1600, 2400], longEdge: 1080, tiles: 2, samples: 64, bounces: 7, radius: 55, textureBudget: 224 }
  }
}

const presetViews = [
  { id: 'hero', label: 'Hero', views: ['hero', 'front'] },
  { id: 'aerial', label: 'Aerial', views: ['aerial'] },
  { id: 'great', label: 'Great room', views: ['great', 'living'] },
  { id: 'primary', label: 'Primary', views: ['primary', 'master', 'bedroom'] },
]

const laPresetViews = [
  { id: 'hero', label: 'Street arrival', views: ['hero'] },
  { id: 'aerial', label: 'Lot and roof plan', views: ['aerial'] },
  { id: 'great', label: 'Living room in daylight', views: ['great'] },
  { id: 'kitchen', label: 'Galley and peninsula', views: ['kitchen'] },
  { id: 'dining', label: 'Dining and pendant', views: ['dining'] },
  { id: 'primary', label: 'Primary suite', views: ['master'] },
  { id: 'bedroom', label: 'Guest bedroom', views: ['bedroom'] },
  { id: 'bath', label: 'Bath finishes', views: ['bath'] },
  { id: 'deck', label: 'Covered deck lounge', views: ['deckwalk'] },
]

export function photoPresets(home: HomeSpec): PhotoShot[] {
  return (hasLaInteriors(home) ? laPresetViews : presetViews).flatMap(({ id, label, views }) => {
    const view = views.map((key) => home.views.find((v) => v.id === key)).find(Boolean)
    return view ? [{ id, label, view }] : []
  })
}
