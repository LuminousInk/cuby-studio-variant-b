import { readSurfaceColors, type SurfaceColors } from '../model/surfaceColor'
import { isProjectionMode, type ProjectionMode } from '../nav/projections'
import { homeOptions, type HomeOptions } from '../model/options'
import { readFloorFinishes, type FloorFinishes } from '../model/surfaceFinish'
import { hasLaInteriors, LA_REBUILD_STYLES } from '../model/homes/laRebuildStyles'
import { canonicalInterior, hasInteriorPackages } from '../furniture/interiorPackages'
import { RECIPE_PACKAGE_IDS } from '../furniture/recipePackages'
import { normalizeSpec } from '../builder/normalize'
import { authoredZone, exteriorStyle, wallKey } from '../model/exterior'
import type { ExteriorDesign } from '../model/exterior'
import type { Finishes, HomeSpec } from '../model/spec'
import { UPGRADE_KEYS, validUpgrade, type Upgrades } from '../model/configuration'
import { decodeWallPaint, emptyWallPaint, encodeWallPaint, type WallPaint } from '../model/wallFinish'
import { decodeFurnitureEdits } from '../editor/furnitureEdits'
import type { FurnitureEdits } from '../editor/furnitureEdits'
import { HOUR_MAX, HOUR_MIN, hourForHome } from '../engine/sky'
import { LOOKS, type Look } from '../engine/looks'
import { DEFAULT_SKY, SKY_MODES, type SkyMode } from '../engine/weather'
import { DOOR_FINISHES, FRAME_COLORS, INTERIOR_PALETTES, METAL_FINISHES, SIDING_FINISHES, STUCCO_FINISHES, TRIM_FINISHES, interiorPalette } from '../engine/materials'

export type Panel = null | 'design' | 'homes' | 'photo' | 'edit' | 'views' | 'tools' | 'share' | 'credits' | 'gallery' | 'photo-tour' | 'materials' | 'options'

export interface AppState {
  homeId: string
  finishes: Finishes
  upgrades: Upgrades
  wallPaint: WallPaint
  exterior?: ExteriorDesign
  colors?: SurfaceColors
  furniture?: FurnitureEdits
  floors?: FloorFinishes
  variants?: HomeOptions
  projection?: ProjectionMode
  viewOnly?: true
  /** time of day in hours (HOUR_MIN..HOUR_MAX from engine/sky) */
  hour: number
  look: Look
  sky: SkyMode
  viewId: string | null
}

// option lists in a fixed order: the share code stores indices into these
export const FINISH_KEYS: (keyof Finishes)[] = ['siding', 'metal', 'stucco', 'roof', 'trim', 'frames', 'door', 'interior']
export const OPTIONS: Record<keyof Finishes, string[]> = {
  siding: Object.keys(SIDING_FINISHES),
  metal: Object.keys(METAL_FINISHES),
  stucco: Object.keys(STUCCO_FINISHES),
  roof: Object.keys(METAL_FINISHES),
  trim: Object.keys(TRIM_FINISHES),
  frames: Object.keys(FRAME_COLORS),
  door: Object.keys(DOOR_FINISHES),
  interior: [...Object.keys(INTERIOR_PALETTES), ...Array.from({ length: 5 }, (_, i) => LA_REBUILD_STYLES[i]?.id ?? ''), ...RECIPE_PACKAGE_IDS],
}

/** Legacy code and optional look and sky, followed by packages in fixed category order. */
export function encodeState(s: AppState): string {
  const digits = FINISH_KEYS.map((k) => Math.max(0, OPTIONS[k].indexOf(s.finishes[k] as string)).toString(36)).join('')
  const steps = Math.round(s.hour * 12)
  // Keep the five-minute prefix readable by older viewers and preserve exact preset times.
  const hour = 'h' + steps.toString(36) + (s.hour === steps / 12 ? '' : ':' + s.hour)
  const sky = s.sky === DEFAULT_SKY ? '' : '~' + SKY_MODES.indexOf(s.sky)
  const look = s.look === 'Natural' && !sky ? '' : '~' + s.look.toLowerCase()
  const fields = UPGRADE_KEYS.map((key) => s.upgrades[key] ?? '').join('.').replace(/\.+$/, '')
  const paint = encodeWallPaint(s.wallPaint)
  const suffix = paint !== ';' ? `!${fields}!w${paint}` : fields ? '!' + fields : ''
  const exterior = s.exterior
  const walls = Object.entries(exterior?.walls ?? {}).sort(([a], [b]) => a.localeCompare(b))
  const design = exterior?.primary || exterior?.secondary || walls.length
    ? '@' + [exterior?.primary ?? '', exterior?.secondary ?? '', ...walls.map(([key, value]) => `${encodeURIComponent(key)}=${value}`)].join(',')
    : ''
  const furniture = s.furniture?.length ? 'f' + encodeURIComponent(JSON.stringify(s.furniture)) : ''
  const floors = s.floors && Object.keys(s.floors).length ? 's' + encodeURIComponent(JSON.stringify(s.floors)) : ''
  const variants = s.variants && Object.keys(s.variants).length ? 'o' + encodeURIComponent(JSON.stringify(s.variants)) : ''
  const extras = s.projection ? `${design || '@'}@${furniture}@${floors}@${variants}@${s.projection}`
    : variants ? `${design || '@'}@${furniture}@${floors}@${variants}`
    : floors ? `${design || '@'}@${furniture}@${floors}` : furniture ? `${design || '@'}@${furniture}` : design
  const colors = s.colors && Object.keys(s.colors).length ? 'c' + encodeURIComponent(JSON.stringify(s.colors)) : ''
  const complete = colors ? `@${design.slice(1)}@${furniture}@${floors}@${variants}@${s.projection ?? ''}@${colors}` : extras
  return `cuby-${s.homeId}-${digits}-${hour}${s.viewId ? '-' + s.viewId : ''}${look}${sky}${suffix}${complete}`
}

export function decodeState(code: string, homes: HomeSpec[]): AppState | null {
  const [configuration, design = '', furnitureField = '', floorField = '', variantField = '', projection, colorField = ''] = code.replace(/^#/, '').split('@', 7)
  const [legacy, packages = '', paint = ''] = configuration.split('!', 3)
  const [c, lookId, skyId] = legacy.split('~', 3)
  if (!c.startsWith('cuby-')) return null
  const body = c.slice(5)
  // home ids contain dashes: match the longest known id prefix
  const home = [...homes].sort((a, b) => b.id.length - a.id.length).find((h) => body === h.id || body.startsWith(h.id + '-'))
  if (!home) return null
  const rest = body.slice(home.id.length + 1).split('-')
  const finishes = { ...home.finishes }
  const digits = rest[0] ?? ''
  FINISH_KEYS.forEach((k, i) => {
    const d = digits[i]
    if (d === undefined) return
    const v = OPTIONS[k][parseInt(d, 36)]
    if (v) (finishes as Record<string, string>)[k] = v
  })
  if (hasLaInteriors(home)) finishes.interior = canonicalInterior(home, finishes.interior)
  else if (!Object.hasOwn(INTERIOR_PALETTES, finishes.interior)) {
    finishes.interior = hasInteriorPackages(home) ? canonicalInterior(home, finishes.interior) : home.finishes.interior
  }
  const look = LOOKS.find((value) => value.toLowerCase() === lookId) ?? 'Natural'
  const sky = SKY_MODES.find((_, i) => String(i) === skyId) ?? DEFAULT_SKY
  const fields = packages.split('.')
  const upgrades: Upgrades = {}
  for (const [index, key] of UPGRADE_KEYS.entries()) {
    if (validUpgrade(home, key, fields[index])) Object.assign(upgrades, { [key]: fields[index] })
  }
  const wallPaint = paint.startsWith('w') ? decodeWallPaint(paint.slice(1)) : emptyWallPaint()
  const exterior = decodeExterior(design, home)
  const furniture = decodeFurnitureEdits(furnitureField)
  let floors: FloorFinishes | undefined
  if (floorField.startsWith('s')) {
    try { floors = readFloorFinishes(home, JSON.parse(decodeURIComponent(floorField.slice(1)))) }
    catch { /* An invalid room finish does not invalidate the rest of the design. */ }
  }
  let variants: HomeOptions | undefined
  if (variantField.startsWith('o')) {
    try {
      const selected = homeOptions(home, JSON.parse(decodeURIComponent(variantField.slice(1))))
      if (Object.keys(selected).length) variants = selected
    } catch { /* Ignore malformed options independently of the other settings. */ }
  }
  let colors: SurfaceColors | undefined
  if (colorField.startsWith('c')) {
    try { colors = readSurfaceColors(JSON.parse(decodeURIComponent(colorField.slice(1)))) }
    catch { /* Keep the rest of the configuration when a colour field is damaged. */ }
  }
  return { ...(colors && { colors }), ...(floors && { floors }), ...(variants && { variants }), ...(isProjectionMode(projection) && { projection }), homeId: home.id, finishes, upgrades, wallPaint, ...(exterior && { exterior }), ...(furniture && { furniture }),
    hour: decodeHour(rest[1] ?? '', home), look, sky, viewId: rest.slice(2).join('-') || null }
}

function decodeExterior(field: string, home: HomeSpec): ExteriorDesign | undefined {
  if (!field) return undefined
  const [primary, secondary, ...entries] = field.split(',')
  const exterior: ExteriorDesign = {}
  if (exteriorStyle(primary)) exterior.primary = primary
  if (exteriorStyle(secondary)) exterior.secondary = secondary
  if (entries.length) {
    const keys = new Set(normalizeSpec(home).levels.flatMap((level) =>
      level.walls.filter((wall) => wall.outside).map((wall) => wallKey(level.id, wall.id))))
    const walls: Record<string, string> = {}
    for (const entry of entries) {
      const [encoded, value] = entry.split('=', 2)
      if (!exteriorStyle(value) && !authoredZone(value)) continue
      try {
        const key = decodeURIComponent(encoded)
        if (keys.has(key)) walls[key] = value
      } catch {
        // A damaged wall id does not invalidate the rest of the configuration.
      }
    }
    if (Object.keys(walls).length) exterior.walls = walls
  }
  return Object.keys(exterior).length ? exterior : undefined
}

/** Five-minute steps with an optional exact hour, or a legacy named preset. */
function decodeHour(field: string, home: HomeSpec): number {
  if (field.startsWith('h')) {
    const [coarse, exact] = field.slice(1).split(':', 2)
    const steps = parseInt(coarse, 36)
    if (Number.isFinite(steps)) {
      const preciseHour = exact ? Number(exact) : NaN
      const hour = Number.isFinite(preciseHour) ? preciseHour : steps / 12
      return Math.min(HOUR_MAX, Math.max(HOUR_MIN, hour))
    }
  }
  const sky = field === 'day' || field === 'dusk' || field === 'night' ? field : field ? 'golden' : undefined
  return hourForHome(home, sky)
}

export function finishLabel(k: keyof Finishes, v: string): string {
  switch (k) {
    case 'siding': return SIDING_FINISHES[v]?.label ?? v
    case 'metal': case 'roof': return METAL_FINISHES[v]?.label ?? v
    case 'stucco': return STUCCO_FINISHES[v]?.label ?? v
    case 'trim': return TRIM_FINISHES[v]?.label ?? v
    case 'door': return DOOR_FINISHES[v]?.label ?? v
    case 'interior': return interiorPalette(v).label
    case 'frames': return v[0].toUpperCase() + v.slice(1)
  }
}

export function finishSwatch(k: keyof Finishes, v: string): string {
  switch (k) {
    case 'siding': return ({ 'natural-cedar': 'linear-gradient(90deg,#b8743d,#cf8d52 30%,#a9662f 55%,#c98447)', 'smoked-oak': 'linear-gradient(90deg,#6b5f52,#857565 35%,#5e5346 60%,#7a6b5c)', charcoal: 'linear-gradient(90deg,#2f2e2d,#3c3a38 40%,#2a2928)', weathered: 'linear-gradient(90deg,#9b9690,#b3aea7 40%,#8f8a84)' } as Record<string, string>)[v] ?? '#888'
    case 'metal': case 'roof': return METAL_FINISHES[v]?.color ?? '#555'
    case 'stucco': return STUCCO_FINISHES[v]?.color ?? '#ddd'
    case 'trim': return TRIM_FINISHES[v]?.color ?? '#111'
    case 'frames': return FRAME_COLORS[v as keyof typeof FRAME_COLORS] ?? '#111'
    case 'door': return DOOR_FINISHES[v]?.wood ? 'linear-gradient(90deg,#c9a06e,#b08454)' : DOOR_FINISHES[v]?.color ?? '#111'
    case 'interior': {
      const p = interiorPalette(v)
      return p ? `linear-gradient(135deg, ${p.fabric} 0 33%, ${p.cabinetTint === '#ffffff' ? '#8a6446' : p.cabinetTint} 33% 66%, ${p.tileTint === '#ffffff' ? '#d9cdb8' : p.tileTint} 66%)` : '#ccc'
    }
  }
}

export const FINISH_TITLES: Record<keyof Finishes, string> = {
  siding: 'Wood siding', metal: 'Metal panels', stucco: 'Stucco', roof: 'Roof', trim: 'Trim & posts', frames: 'Window frames', door: 'Front door', interior: 'Interior palette',
}

/** Shared website links are self-contained, including views opened directly from the Share panel. */
export function encodeQueryState(state: AppState): URLSearchParams {
  const params = new URLSearchParams({
    home: state.homeId,
    finishes: JSON.stringify(state.finishes),
    options: JSON.stringify({ ...state.variants, upgrades: state.upgrades }),
    hour: String(state.hour),
    view: state.viewId ?? '_',
  })
  if (state.projection) params.set('projection', state.projection)
  if (state.viewOnly) params.set('viewOnly', '1')
  if (state.look !== 'Natural') params.set('look', state.look)
  if (state.sky !== DEFAULT_SKY) params.set('sky', state.sky)
  if (state.colors || state.exterior || state.furniture?.length || state.floors || encodeWallPaint(state.wallPaint) !== ';') {
    params.set('config', encodeState(state))
  }
  return params
}

function readObject(text: string | null): Record<string, unknown> {
  try {
    const value: unknown = text && JSON.parse(text)
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  } catch { /* An individual query field can be malformed. */ }
  return {}
}

export function decodeQueryState(search: string, homes: HomeSpec[]): AppState | null {
  const params = new URLSearchParams(search)
  if (!['finishes', 'options', 'hour', 'projection', 'viewOnly'].some((field) => params.has(field))) return null
  const home = homes.find(({ id }) => id === params.get('home'))
  if (!home) return null
  const encoded = decodeState(params.get('config') ?? '', [home])
  const requested = readObject(params.get('finishes'))
  const finishes = { ...home.finishes }
  for (const key of FINISH_KEYS) {
    const value = requested[key]
    if (typeof value === 'string' && OPTIONS[key].includes(value)) Object.assign(finishes, { [key]: value })
  }
  if (hasLaInteriors(home)) finishes.interior = canonicalInterior(home, finishes.interior)
  else if (!Object.hasOwn(INTERIOR_PALETTES, finishes.interior)) {
    finishes.interior = hasInteriorPackages(home) ? canonicalInterior(home, finishes.interior) : home.finishes.interior
  }
  const choice = readObject(params.get('options'))
  const variants = homeOptions(home, choice)
  const packageValues = choice.upgrades && typeof choice.upgrades === 'object' ? choice.upgrades as Record<string, unknown> : {}
  const upgrades: Upgrades = {}
  for (const key of UPGRADE_KEYS) {
    const value = packageValues[key]
    if (typeof value === 'string' && validUpgrade(home, key, value)) Object.assign(upgrades, { [key]: value })
  }
  const hour = params.has('hour') && params.get('hour')?.trim() ? Number(params.get('hour')) : NaN
  const projection = params.get('projection')
  const viewId = home.views.find(({ id }) => id === params.get('view'))?.id ?? null
  return {
    homeId: home.id, finishes, upgrades, viewId, wallPaint: encoded?.wallPaint ?? emptyWallPaint(),
    ...(encoded?.colors && { colors: encoded.colors }),
    ...(encoded?.exterior && { exterior: encoded.exterior }),
    ...(encoded?.furniture && { furniture: encoded.furniture }),
    ...(encoded?.floors && { floors: encoded.floors }),
    ...(Object.keys(variants).length && { variants }),
    ...(isProjectionMode(projection) && { projection }),
    ...(params.get('viewOnly') === '1' && { viewOnly: true }),
    hour: Number.isFinite(hour) ? Math.min(HOUR_MAX, Math.max(HOUR_MIN, hour)) : hourForHome(home),
    look: LOOKS.find((look) => look === params.get('look')) ?? 'Natural',
    sky: SKY_MODES.find((mode) => mode === params.get('sky')) ?? DEFAULT_SKY,
  }
}
