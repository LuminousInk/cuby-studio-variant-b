import { describe, expect, it } from 'vitest'
import { blankPlan } from '../editor/drawingImport'
import { archToHome, homeToArch } from './arch'
import { archExamples, archPrompt } from './archExamples'
import { HOMES } from './homes/all'
import type { HomeSpec, LevelSpec, V2 } from './spec'

const publicHomes = HOMES.filter((home) => home.id !== 'la-rebuild')
const geometry = (spec: HomeSpec) => spec.levels.map(({ corners, walls, rooms, ...level }) => ({
  ...level,
  walls: walls.map(({ a, b, ...w }) => ({ ...w, a: corners[a], b: corners[b] })),
  rooms: rooms.map(({ poly, ...r }) => ({ ...r, poly: poly.map((id) => corners[id]) })),
}))
function roundNumbers(value: unknown): unknown {
  if (typeof value === 'number') return Math.round(value * 1e8) / 1e8
  if (Array.isArray(value)) return value.map(roundNumbers)
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, roundNumbers(v)]))
  return value
}

describe('ArchLang plans', () => {
  it('covers the five public homes', () => expect(publicHomes).toHaveLength(5))

  it.each([...publicHomes, blankPlan(publicHomes[0])])('round-trips $name', (home) => {
    const { arch, losses } = homeToArch(home)
    const result = archToHome(arch, home.id)
    expect(result.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([])
    expect(result.home?.name).toBe(home.name)
    expect(roundNumbers(geometry(result.home!))).toEqual(roundNumbers(geometry(home)))
    expect(result.home?.finishes.interior).toBe(home.finishes.interior)
    expect(losses).toHaveLength(2)
  })

  it('round-trips structural columns on their level', () => {
    const [home] = publicHomes
    const columns = [{ at: [3, 4] as V2, size: 0.16 }, { at: [-2, 0] as V2, size: 0.12 }]
    const [floor, ...upper] = home.levels
    const { arch } = homeToArch({ ...home, levels: [{ ...floor, columns }, ...upper] })
    expect(archToHome(arch).home?.levels.find(({ id }) => id === floor.id)?.columns).toEqual(columns)
  })

  it.each(archExamples)('opens the $name example', ({ source }) => {
    const { home, diagnostics } = archToHome(source)
    expect(diagnostics).toEqual([])
    expect(home?.levels.flatMap((L) => L.walls).length).toBeGreaterThan(4)
    expect(home?.roofs.length).toBeGreaterThan(0)
  })

  it('keeps the courtyard open to the sky and preserves the stairwell', () => {
    const { home } = archToHome(archExamples[2].source)
    const shades = (r: HomeSpec['roofs'][number], [x, z]: V2) => Math.abs(r.x - x) < r.w / 2 && Math.abs(r.z - z) < r.d / 2
    expect(home?.roofs.some((r) => shades(r, [6, 7]))).toBe(false)
    expect(home?.levels[1].elevation).toBe(3.25)
    expect(home?.levels[0].stairs).toHaveLength(1)
    expect(home?.levels[1].rooms.find((r) => r.id === 'stairwell')?.floorVisible).toBe(false)
  })

  it('points to the offending line and leaves the original plan untouched', () => {
    const line = '  door id=entry on missing_wall at 4700 width 950 swing in'
    const source = archExamples[0].source.replace(/^  door id=entry.*$/m, line)
    expect(archToHome(source)).toMatchObject({ home: null, diagnostics: [{
      severity: 'error', code: 'E_OPENING_HOST', line: 17, source: line,
    }] })
  })

  it('accepts stock ArchLang centre-line placement and reports wall bounds', () => {
    const source = `plan "A Room" {
      units mm
      wall id=shell exterior thickness 200 { (0,0) (5000,0) (5000,4000) (0,4000) close }
      room id=r_main at (0,0) size 5000x4000 label "Room" uses living
      door id=d_in on shell at 60% width 900 swing in
      window id=w_n on shell at 10% width 1500
      title { project "A Room" drawn_by "Architect" }
    }`
    const { home, diagnostics } = archToHome(source)
    expect(diagnostics).toEqual([])
    const L = home?.levels[0] as LevelSpec
    expect(L.walls[2].openings?.[0].at).toBeCloseTo(1.8)
    expect(L.walls[0].openings?.[0].kind).toBe('window')
    expect(archToHome(source.replace('at 60%', 'at 50%')).diagnostics[0].code).toBe('E_OPENING_OUTSIDE')
  })

  it('shows access and daylight advisories on the declared room line', () => {
    const source = `plan "Small plan" {
  wall id=shell exterior thickness 200 { (0,0) (5000,0) (5000,4000) (0,4000) close }
  room id=sleep at (0,0) size 5000x4000 label "Bedroom" uses bedroom
}`
    const { home, diagnostics } = archToHome(source)
    expect(home).not.toBeNull()
    expect(diagnostics).toEqual(expect.arrayContaining(['W_ROOM_DISCONNECTED', 'W_ROOM_NO_DAYLIGHT'].map((code) =>
      expect.objectContaining({ code, severity: 'warning', line: 3, source: expect.stringContaining('room id=sleep') }))))
  })

  it('provides two complete prompt examples', () => {
    expect(archPrompt).toContain('Ask me about lot size')
    expect(archPrompt).toContain(archExamples[0].source)
    expect(archPrompt).toContain(archExamples[2].source)
  })
})
