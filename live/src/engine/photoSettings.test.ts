import { describe, expect, it } from 'vitest'
import { HOMES } from '../model/homes/all'
import { photoPresets } from './photoSettings'

describe('photo presets', () => {
  it.each(HOMES.filter(({ id }) => id !== 'la-rebuild'))('uses four authored views for $id', (home) => {
    const presets = photoPresets(home)
    expect(presets.map(({ id }) => id)).toEqual(['hero', 'aerial', 'great', 'primary'])
    expect(presets.map(({ view }) => view?.mode)).toEqual(['orbit', 'orbit', 'walk', 'walk'])
    for (const { view } of presets) expect(home.views).toContain(view)
  })
  it('offers the LA Rebuild interiors and covered deck for photography', () => {
    const home = HOMES.find(({ id }) => id === 'la-rebuild')!
    const presets = photoPresets(home)
    expect(presets.map(({ id }) => id)).toEqual(['hero', 'aerial', 'great', 'kitchen', 'dining', 'primary', 'bedroom', 'bath', 'deck'])
    for (const { view } of presets) expect(home.views).toContain(view)
  })
})
