import { expect, it } from 'vitest'
import { HOMES } from '../model/homes/all'
import { wallRoomKey } from '../model/wallFinish'
import { decodeQueryState, decodeState, encodeQueryState, encodeState } from './state'
import type { AppState } from './state'
import { artifactLink, artifactPage, embedSnippet, websiteLink } from './ShareLinks'

it('restores finishes, options, precise time, view and local surface changes from a website URL', () => {
  const base = decodeState('cuby-woodland-modern', HOMES)!
  const state: AppState = { ...base, finishes: { ...base.finishes, siding: 'charcoal' }, upgrades: { kitchen: 'dark' },
    hour: 18.2374, viewId: 'great', viewOnly: true, look: 'Natural',
    colors: { roof: { hex: '#41423d', finish: 'matte' } },
    variants: { roof: 'alternate', kitchen: 'open' }, floors: { [wallRoomKey('main', 'great')]: 'stone' } }
  const shared = websiteLink(state, 'https://example.com/studio/app/?preload=1#old')
  expect(shared.hash).toBe('')
  expect(shared.searchParams.get('home')).toBe(state.homeId)
  expect(shared.searchParams.has('preload')).toBe(false)
  expect(shared.searchParams.get('viewOnly')).toBe('1')
  expect(decodeQueryState(shared.search, HOMES)).toEqual(state)
  expect(shared.searchParams.has('projection')).toBe(false)
  shared.searchParams.set('projection', 'top')
  expect(decodeQueryState(shared.search, HOMES)).toEqual(state)
  const { viewOnly: _, ...legacy } = state
  expect(decodeState(encodeState(legacy), HOMES)).toEqual(legacy)
  const iframe = embedSnippet(websiteLink(state, shared.href, true), 'Room "A"')
  expect(iframe).toContain('&amp;embed=1')
  expect(iframe).toContain('Room &quot;A&quot; walkthrough')
})

it('rejects invalid query values independently and leaves a normal landing link alone', () => {
  expect(decodeQueryState('?home=woodland-modern', HOMES)).toBeNull()
  expect(decodeQueryState('?home=missing&viewOnly=1', HOMES)).toBeNull()
  const query = encodeQueryState(decodeState('cuby-woodland-modern', HOMES)!)
  query.set('view', 'missing')
  query.set('hour', 'Infinity')
  query.set('projection', 'unknown')
  query.set('options', JSON.stringify({ kitchen: 'open', roof: 'unknown', upgrades: { kitchen: 'bad', flooring: 'smoked' } }))
  query.set('finishes', '{"frames":"bad","siding":"charcoal"}')
  expect(decodeQueryState(query.toString(), HOMES)).toMatchObject({
    viewId: null, upgrades: { flooring: 'smoked' }, variants: { kitchen: 'open' }, finishes: { frames: 'black', siding: 'charcoal' },
  })
})

it('shares artifact settings with a recipient who has no local configuration or custom colours', () => {
  const state = { ...decodeState('cuby-woodland-modern', HOMES)!, hour: 12, viewId: 'great',
    exterior: { primary: 'oak:honey' }, upgrades: { kitchen: 'dark' } }
  const base = artifactPage(['http://localhost/viewer', 'https://claude.ai/artifact/example?old=1#aspen'])!
  const shared = artifactLink(state, base)
  expect(shared.pathname).toBe('/artifact/example')
  expect(shared.search).toBe('')
  expect(decodeState(shared.hash, HOMES)).toEqual(state)
  const readOnly = artifactLink({ ...state, viewOnly: true }, base)
  expect(readOnly.hash).toBe('#view-' + shared.hash.slice(1))
  expect(artifactPage(['https://claude.ai/artifacts/example'])).toBeDefined()
})
