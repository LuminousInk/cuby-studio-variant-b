import { describe, expect, it } from 'vitest'
import { readSiteMessage, readStudioParams } from './embedProtocol'

describe('Studio URL parameters', () => {
  it('keeps standalone defaults and reads the explicit home and view', () => {
    expect(readStudioParams('')).toEqual({ home: null, view: null, embed: false, preload: false, startNew: false })
    expect(readStudioParams('?home=woodland-modern&view=great&start=new&embed=1')).toEqual({
      home: 'woodland-modern', view: 'great', startNew: true, embed: true, preload: false,
    })
  })

  it('requires the documented values and implies embed when preloading', () => {
    expect(readStudioParams('?preload=1&embed=0')).toMatchObject({ embed: true, preload: true })
    expect(readStudioParams('?start=blank&embed=true&preload=0')).toMatchObject({ startNew: false, embed: false, preload: false })
  })
})

describe('Studio parent messages', () => {
  const origin = 'https://cuby.example'
  const parent = {} as Window
  const read = (data: unknown, from = origin, source: Window | null = parent) => readSiteMessage({ origin: from, source, data }, origin, parent)

  it.each(['reveal', 'hide', 'start-new'])('accepts %s from the same-origin parent', (type) => {
    expect(read({ source: 'cuby-site', type })).toEqual({ type })
  })

  it('accepts a home ID and requires a nonempty string', () => {
    expect(read({ source: 'cuby-site', type: 'switch-home', home: 'aspen' })).toEqual({ type: 'switch-home', home: 'aspen' })
    for (const home of [undefined, null, 3, {}, '', '  ']) {
      expect(read({ source: 'cuby-site', type: 'switch-home', home })).toBeNull()
    }
  })

  it('ignores a different origin, window, or message source and malformed messages', () => {
    const hide = { source: 'cuby-site', type: 'hide' }
    expect(read(hide, 'https://other.example')).toBeNull()
    expect(read(hide, origin, {} as Window)).toBeNull()
    expect(read(hide, origin, null)).toBeNull()
    for (const data of [null, 'hide', [], {}, { type: 'hide' }, { ...hide, source: 'cuby-studio' }, { ...hide, type: 'close' }]) {
      expect(read(data)).toBeNull()
    }
  })
})
