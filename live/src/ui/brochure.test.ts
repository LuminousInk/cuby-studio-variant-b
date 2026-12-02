import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Engine } from '../engine/Engine'
import { HOMES } from '../model/homes/all'
import { exportBrochure } from './brochure'
import { saveFile } from './save'
import { EMPTY_EXTERIOR } from '../model/exterior'
import { runSunStudy } from '../sun/study'

vi.mock('./save', () => ({ saveFile: vi.fn(async () => 'Saved brochure') }))
vi.mock('../sun/study', async (importOriginal) => ({
  ...await importOriginal<typeof import('../sun/study')>(),
  runSunStudy: vi.fn(async (_engine, _site, dates: string[]) => ({
    days: dates.map((date) => ({ date, rooms: [], windows: [], first: null, last: null })),
    elapsedMs: 0,
  })),
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('window', { atob, btoa })
})
afterEach(() => { vi.unstubAllGlobals() })

it('captures the five selected LA interior views without rebuilding the edited layout', async () => {
  const home = HOMES.find(({ id }) => id === 'la-rebuild')!
  const original = { ...home, furniture: home.furniture.slice(1) }
  const setFinishes = vi.fn(async () => {})
  const setHour = vi.fn(async () => {})
  const captureView = vi.fn<Engine['captureView']>(async () => '')
  vi.stubGlobal('Image', class {
    async decode() { throw new Error('Preview unavailable') }
  })
  const engine = {
    home: {}, spec: original, hour: 16, presetHour: () => 11,
    setHour, setFinishes, captureView,
  } as unknown as Engine

  expect(await exportBrochure(engine, home, home.finishes, EMPTY_EXTERIOR)).toBe('Saved brochure')
  expect(captureView.mock.calls.slice(-5).map(([view]) => view.id)).toEqual(['great', 'kitchen', 'dining', 'master', 'bath'])
  expect(setFinishes).not.toHaveBeenCalled()
  expect(engine.spec).toBe(original)
  expect(setHour).toHaveBeenLastCalledWith(16)
  expect(new TextDecoder().decode(window.__lastBrochure)).toMatch(/\/Count 6\b/)
  expect(runSunStudy).toHaveBeenCalledWith(engine, expect.any(Object), ['2026-12-21', '2026-03-20', '2026-06-21'], expect.any(AbortSignal), expect.any(Function))
  expect(saveFile).toHaveBeenCalledWith('la-rebuild-brochure.pdf', expect.any(Blob))
})

it.each([
  { change: 'a home switch', sameHome: false },
  { change: 'a reload of the same home', sameHome: true },
])('stops when $change invalidates the scene being photographed', async ({ sameHome }) => {
  const [home, next] = HOMES
  const engine = {
    home: {}, spec: home, hour: 16, presetHour: () => 11,
    setHour: vi.fn(async () => {}),
    captureView: vi.fn(async () => {
      engine.home = {}
      engine.spec = sameHome ? home : next
      return ''
    }),
  }

  await expect(exportBrochure(engine as unknown as Engine, home, home.finishes, EMPTY_EXTERIOR))
    .rejects.toMatchObject({ name: 'AbortError' })
  expect(engine.setHour).not.toHaveBeenCalled()
  expect(saveFile).not.toHaveBeenCalled()
})
