import { hourForHome } from './engine/sky'
import { DEFAULT_SKY } from './engine/weather'
import { DEFAULT_HOME, HOME_ORDER, loadAuthoredHome, stageHome } from './model/homes'
import type { HomeCard } from './model/homes'
import { CUSTOM_HOME_PREFIX, getCustomHomes, getHomeOverride } from './model/homes/overrides'
import type { HomeSpec } from './model/spec'
import { emptyWallPaint } from './model/wallFinish'
import { readStudioParams } from './ui/embedProtocol'
import { hasLandingRenders, preloadLandingPhoto } from './ui/Landing'
import { artifactConfiguration, artifactPage } from './ui/ShareLinks'
import { decodeQueryState, decodeState, sharedHome } from './ui/state'
import type { AppState } from './ui/state'

export const hideUi = new URLSearchParams(location.search).get('ui') === '0'
export const entry = readStudioParams(location.search)
export const artifact = artifactPage()
export const draftId = CUSTOM_HOME_PREFIX + 'draft'
export const makeDraftHome = async (): Promise<HomeSpec> => {
  const template = stageHome(await loadAuthoredHome(DEFAULT_HOME))
  return { ...template, id: draftId, name: 'New home', site: { ...template.site, sky: 'day' }, openingLight: undefined }
}

export function startingState(home: HomeSpec, viewId: string | null = null): AppState {
  return { homeId: home.id, finishes: { ...home.finishes }, upgrades: {}, wallPaint: emptyWallPaint(), hour: hourForHome(home), look: 'Natural', sky: DEFAULT_SKY, viewId }
}

function artifactRoute(hash: string): string {
  if (!artifact) return ''
  const route = hash.replace(/^#/, '')
  if (route || entry.home || entry.view) return route
  try { return localStorage.getItem('cuby.artifact.last-home') ?? '' }
  catch { return '' }
}

function catalogHome(id: string | null, homes: readonly HomeCard[]): HomeCard | undefined {
  return homes.find((home) => home.id === id)
}

function queryConfiguredHome(search: string, homes: readonly HomeCard[]): HomeCard | undefined {
  const params = new URLSearchParams(search)
  if (['finishes', 'options', 'hour', 'config', 'viewOnly'].some((field) => params.has(field))) {
    return catalogHome(params.get('home'), homes)
  }
}

export async function readRoute(hash: string, search: string, homes: readonly HomeCard[], allowQuery: boolean, current = () => true) {
  const route = artifactRoute(hash)
  const viewOnly = route.startsWith('view-')
  const artifactId = viewOnly ? route.slice(5) : route
  const artifactShare = viewOnly && artifactId.startsWith('cuby-')
  const artifactHome = artifactShare ? sharedHome(artifactId, homes) : catalogHome(artifactId, homes)
  const codeHome = sharedHome(hash, homes)
  const queryHome = allowQuery ? queryConfiguredHome(search, homes) : undefined
  const selected = artifactHome ?? codeHome ?? queryHome
  if (!selected) return null
  const authored = await loadAuthoredHome(selected.id)
  if (!current()) return null
  const base = stageHome(authored)
  let state: AppState | null = null
  if (artifactHome) {
    if (artifactShare) state = decodeState(artifactId, [base])
    else {
      try { state = decodeState(localStorage.getItem(artifactConfiguration(base.id)) ?? '', [base]) }
      catch { /* Local storage can be unavailable. */ }
    }
    state = { ...(state ?? startingState(base)), ...(viewOnly && { viewOnly: true }) }
  } else if (codeHome) state = decodeState(hash, [base])
  const queryState = queryHome?.id === base.id ? decodeQueryState(search, [base]) : null
  return { base, state: state ?? queryState ?? startingState(base), queryEntry: Boolean(queryHome) }
}

export async function prepareStudioOpening() {
  const homes = [...HOME_ORDER, ...getCustomHomes()]
  const { hash, search } = location
  const selectedId = catalogHome(entry.home, homes)?.id ?? DEFAULT_HOME
  const landingId = catalogHome(artifactRoute(hash), homes)?.id ?? selectedId
  const landingHomeId = !entry.embed && !entry.startNew && !hideUi && !hash && !entry.view
    && !queryConfiguredHome(search, homes) && hasLandingRenders(landingId) ? landingId : null
  if (landingHomeId) preloadLandingPhoto(landingHomeId)
  const route = entry.startNew ? null : await readRoute(hash, search, homes, true)
  const base = route?.base ?? (entry.startNew ? await makeDraftHome() : stageHome(await loadAuthoredHome(selectedId)))
  return { base, state: route?.state ?? startingState(getHomeOverride(base) ?? base, entry.view),
    queryEntry: route?.queryEntry ?? false, landingHomeId }
}
