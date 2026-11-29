import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Engine } from '../engine/Engine'
import { HOMES } from '../model/homes'
import { exportBrochure } from './brochure'
import { saveFile } from './save'
import { EMPTY_EXTERIOR } from '../model/exterior'

vi.mock('./save', () => ({ saveFile: vi.fn(async () => 'Saved brochure') }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('window', { atob, btoa })
})
afterEach(() => { vi.unstubAllGlobals() })

it('restores the exact LA layout after photographing the stock interior styles', async () => {
  const home = HOMES.find(({ id }) => id === 'la-rebuild')!
  const original = { ...home, furniture: home.furniture.slice(1) }
  const setFinishes = vi.fn(async () => {})
  const engine = {
    home: {}, spec: original, hour: 16, presetHour: () => 11,
    setHour: vi.fn(async () => {}), setFinishes,
    captureView: vi.fn(async () => ''),
  } as unknown as Engine

  expect(await exportBrochure(engine, home, home.finishes, EMPTY_EXTERIOR)).toBe('Saved brochure')
  expect(setFinishes.mock.calls.length).toBeGreaterThan(1)
  expect(setFinishes).toHaveBeenLastCalledWith(home.finishes, {}, false, original)
  expect(saveFile).toHaveBeenCalledWith('la-rebuild-brochure.pdf', expect.any(Blob))
})

it('stops when a home switch invalidates the scene being photographed', async () => {
  const [home, next] = HOMES
  const engine = {
    home: {}, spec: home, hour: 16, presetHour: () => 11,
    setHour: vi.fn(async () => {}),
    captureView: vi.fn(async () => {
      engine.home = {}
      engine.spec = next
      return ''
    }),
  }

  await expect(exportBrochure(engine as unknown as Engine, home, home.finishes, EMPTY_EXTERIOR))
    .rejects.toMatchObject({ name: 'AbortError' })
  expect(engine.setHour).not.toHaveBeenCalled()
  expect(saveFile).not.toHaveBeenCalled()
})
