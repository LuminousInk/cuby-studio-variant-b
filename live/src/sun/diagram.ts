import { civilDay, civilInstant, SEASONS, solarEvents, solarPosition, sunVector } from './solar'
import type { SolarSite } from './solar'

export type SunPoint = [east: number, up: number, south: number]
export interface SunLine { points: SunPoint[]; color: string; dashed?: boolean; hour?: number }

const horizon = '#9baaba'
export const selectedDayColor = '#fff0b0'

function dayPaths(date: string, site: SolarSite, yaw: number): SunPoint[][] {
  // Draw the entire daylight arc intersecting this civil day, including polar days.
  const start = civilInstant(date, 0, site.timeZone)
  const end = civilInstant(civilDay(date, 1), 0, site.timeZone)
  const events = solarEvents(date, site)
  const times = new Set<number>()
  for (let i = 0; i <= 96; i++) times.add(start + (end - start) * i / 96)
  for (const time of [events.sunrise, events.sunset]) if (time !== null) times.add(time)
  const paths: SunPoint[][] = []
  let path: SunPoint[] = []
  for (const time of [...times].sort((a, b) => a - b)) {
    const position = solarPosition(time, site)
    if (position.elevation >= -0.8331) {
      path.push(sunVector({ ...position, elevation: Math.max(0, position.elevation) }, yaw))
    } else if (path.length) {
      paths.push(path)
      path = []
    }
  }
  if (path.length) paths.push(path)
  return paths
}

export function sunDiagram(date: string, site: SolarSite, yaw = 0): SunLine[] {
  const year = date.slice(0, 4)
  const ring = Array.from({ length: 97 }, (_, i): SunPoint => sunVector({ azimuth: i * 360 / 96, elevation: 0 }, yaw))
  const lines: SunLine[] = [{ points: ring, color: horizon }]
  const seasonal = SEASONS.map((season) => ({ ...season, day: `${year}-${season.date}` }))
  for (const hour of [8, 10, 12, 14, 16, 18]) {
    const points = seasonal.slice(0, 3).map(({ day }) => solarPosition(civilInstant(day, hour * 60, site.timeZone), site))
      .filter(({ elevation }) => elevation >= 0).map((position) => sunVector(position, yaw))
    lines.push({ points, color: horizon, dashed: true, hour })
  }
  const analemma: SunPoint[] = []
  const jan1 = year + '-01-01'
  for (let i = 0; i <= 52; i++) {
    const day = civilDay(jan1, i === 52 ? 0 : i * 7)
    // At a fixed UTC time the figure is continuous across clock changes.
    const utc = Date.parse(day + 'T12:00:00Z') - site.longitude / 15 * 3_600_000
    const position = solarPosition(utc, site)
    if (position.elevation >= 0) analemma.push(sunVector(position, yaw))
    else if (analemma.length) lines.push({ points: analemma.splice(0), color: '#f2dfb4', dashed: true })
  }
  lines.push({ points: analemma, color: '#f2dfb4', dashed: true })
  for (const season of [...seasonal.filter((season) => season.day !== date), ...seasonal.filter((season) => season.day === date)]) {
    for (const points of dayPaths(season.day, site, yaw)) lines.push({ points, color: season.color })
  }
  if (!seasonal.some(({ day }) => day === date)) {
    for (const points of dayPaths(date, site, yaw)) lines.push({ points, color: selectedDayColor })
  }
  return lines
}

/** Zenith-centred stereographic projection, north up and east to the right. */
export function stereographic([east, up, south]: SunPoint): [number, number] {
  return [east / (1 + up), south / (1 + up)]
}
