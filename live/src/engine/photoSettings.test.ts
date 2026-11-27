import { describe, expect, it } from 'vitest'
import { HOMES } from '../model/homes'
import { photoPresets } from './photoSettings'

describe('photo presets', () => {
  it.each(HOMES)('uses four authored views for $id', (home) => {
    const presets = photoPresets(home)
    expect(presets.map(({ id }) => id)).toEqual(['hero', 'aerial', 'great', 'primary'])
    expect(presets.map(({ view }) => view?.mode)).toEqual(['orbit', 'orbit', 'walk', 'walk'])
    for (const { view } of presets) expect(home.views).toContain(view)
  })
})
