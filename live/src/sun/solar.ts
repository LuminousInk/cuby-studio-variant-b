/**
 * Solar coordinates from Jean Meeus, Astronomical Algorithms, 2nd ed., chs. 22 and 25,
 * using the compact apparent-longitude and obliquity series documented in NOAA's
 * calculator and day spreadsheet: https://gml.noaa.gov/grad/solcalc/calcdetails.html
 * NOAA's horizon/refraction conventions: https://gml.noaa.gov/grad/solcalc/solareqns.PDF
 * Longitude is east-positive. Coordinates are degrees, azimuth clockwise from true north.
 */
const rad = Math.PI / 180
const dayMs = 86_400_000
const minuteMs = 60_000
const wrap = (value: number, period: number) => ((value % period) + period) % period
const sin = (degrees: number) => Math.sin(degrees * rad)
const cos = (degrees: number) => Math.cos(degrees * rad)

export interface SolarSite { latitude: number; longitude: number; timeZone: string }
export const DEFAULT_SOLAR_SITE: SolarSite = { latitude: 34.045, longitude: -118.527, timeZone: 'America/Los_Angeles' }
export const SEASONS = [
  { date: '12-21', label: 'Dec 21', color: '#8cbaff' },
  { date: '03-20', label: 'Mar 20', color: '#62e5be' },
  { date: '06-21', label: 'Jun 21', color: '#ffb85a' },
  { date: '09-22', label: 'Sep 22', color: '#e9a7e9' },
] as const

const clockFormatters = new Map<string, Intl.DateTimeFormat>()

function clockParts(time: number, zone: string) {
  let formatter = clockFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    })
    clockFormatters.set(zone, formatter)
  }
  return Object.fromEntries(formatter.formatToParts(time).map(({ type, value }) => [type, Number(value)]))
}

export function civilMinutes(time: number, zone: string): number {
  const { hour, minute, second } = clockParts(time, zone)
  return hour * 60 + minute + second / 60
}

export function civilDay(date: string, offset = 0): string {
  return new Date(Date.parse(date + 'T00:00:00Z') + offset * dayMs).toISOString().slice(0, 10)
}

/** Local calendar date and minutes since midnight to epoch milliseconds. An ambiguous
 * time uses the earlier occurrence. A skipped time moves forward by the DST gap. */
export function civilInstant(date: string, minutes: number, zone: string): number {
  const wall = Date.parse(date + 'T00:00:00Z') + minutes * minuteMs
  const offsetAt = (time: number) => {
    const { year, month, day, hour, minute, second } = clockParts(time, zone)
    return Date.UTC(year, month - 1, day, hour, minute, second) - Math.floor(time / 1000) * 1000
  }
  const early = wall - offsetAt(wall - dayMs)
  const late = wall - offsetAt(wall + dayMs)
  if (early + offsetAt(early) === wall) return early
  if (late + offsetAt(late) === wall) return late
  return Math.max(early, late)
}

function ephemeris(time: number) {
  const t = (time / dayMs + 2440587.5 - 2451545) / 36525
  const longitude = wrap(280.46646 + t * (36000.76983 + t * 0.0003032), 360)
  const anomaly = 357.52911 + t * (35999.05029 - t * 0.0001537)
  const eccentricity = 0.016708634 - t * (0.000042037 + t * 0.0000001267)
  const center = (1.914602 - t * (0.004817 + t * 0.000014)) * sin(anomaly)
    + (0.019993 - t * 0.000101) * sin(2 * anomaly) + 0.000289 * sin(3 * anomaly)
  const node = 125.04 - 1934.136 * t
  const apparentLongitude = longitude + center - 0.00569 - 0.00478 * sin(node)
  const tilt = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60
    + 0.00256 * cos(node)
  const declination = Math.asin(sin(tilt) * sin(apparentLongitude)) / rad
  const y = Math.tan(tilt * rad / 2) ** 2
  const equationOfTime = 4 / rad * (y * sin(2 * longitude) - 2 * eccentricity * sin(anomaly)
    + 4 * eccentricity * y * sin(anomaly) * cos(2 * longitude)
    - y * y * sin(4 * longitude) / 2 - 1.25 * eccentricity ** 2 * sin(2 * anomaly))
  return { declination, equationOfTime }
}

function refraction(elevation: number): number {
  if (elevation > 85) return 0
  const tangent = Math.tan(elevation * rad)
  if (elevation > 5) return (58.1 / tangent - 0.07 / tangent ** 3 + 0.000086 / tangent ** 5) / 3600
  if (elevation > -0.575) return (1735 + elevation * (-518.2 + elevation * (103.4 + elevation * (-12.79 + 0.711 * elevation)))) / 3600
  return -20.772 / tangent / 3600
}

export function solarPosition(time: number, { latitude, longitude }: SolarSite) {
  const orbit = ephemeris(time)
  const angle = wrap(time / minuteMs + orbit.equationOfTime + longitude * 4, 1440) / 4 - 180
  const { declination } = orbit
  const east = -cos(declination) * sin(angle)
  const north = cos(latitude) * sin(declination) - sin(latitude) * cos(declination) * cos(angle)
  const up = sin(latitude) * sin(declination) + cos(latitude) * cos(declination) * cos(angle)
  const elevation = Math.atan2(up, Math.hypot(east, north)) / rad
  return {
    ...orbit, azimuth: wrap(Math.atan2(east, north) / rad, 360),
    elevation, apparentElevation: elevation + refraction(elevation),
  }
}

/** East, up, south vector, rotated into scene axes when a site yaw is supplied. */
export function sunVector({ azimuth, elevation }: { azimuth: number; elevation: number }, sceneYaw = 0): [number, number, number] {
  const bearing = azimuth * rad + sceneYaw
  const horizontal = cos(elevation)
  return [Math.sin(bearing) * horizontal, sin(elevation), -Math.cos(bearing) * horizontal]
}

/** Event timestamps in UTC. A missing event at high latitude is null. The civil
 * day check also handles locations whose time zone is far from their longitude. */
export function solarEvents(date: string, site: SolarSite) {
  const start = civilInstant(date, 0, site.timeZone)
  const end = civilInstant(civilDay(date, 1), 0, site.timeZone)
  const transit = start + (end - start) / 2
  const solarMidnight = Math.round((transit + (site.longitude * 4 - 720) * minuteMs) / dayMs) * dayMs
  const event = (direction: -1 | 0 | 1) => {
    for (const day of [0, -1, 1]) {
      const base = solarMidnight + day * dayMs + (720 - 4 * site.longitude) * minuteMs
      let time = base + direction * 6 * 60 * minuteMs
      for (let i = 0; i < 4; i++) {
        const { equationOfTime, declination } = ephemeris(time)
        const cosHour = (sin(-0.833) - sin(site.latitude) * sin(declination)) / (cos(site.latitude) * cos(declination))
        if (direction && Math.abs(cosHour) > 1) { time = NaN; break }
        time = base + ((direction ? direction * Math.acos(cosHour) / rad * 4 : 0) - equationOfTime) * minuteMs
      }
      if (time >= start && time < end) return time
    }
    return null
  }
  return { sunrise: event(-1), solarNoon: event(0), sunset: event(1) }
}
