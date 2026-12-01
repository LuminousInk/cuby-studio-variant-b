import { unzipSync, strFromU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { exportSweetHome } from '../editor/sweetHomeExport'
import { archToHome, homeToArch } from './arch'
import { HOMES } from './homes'
import { hotspotImage, hotspotLink, hotspotOpacity, readHotspots } from './hotspots'
import type { HotspotSpec } from './spec'

describe('hotspots', () => {
  const homes = HOMES.filter(({ id }) => id !== 'la-rebuild')
  it.each(homes)('round-trips the positions, room IDs and camera views for $name', (home) => {
    expect(home.hotspots?.length).toBeGreaterThanOrEqual(2)
    expect(home.hotspots?.length).toBeLessThanOrEqual(3)
    expect(readHotspots(JSON.parse(JSON.stringify(home.hotspots)), home.levels)).toEqual(home.hotspots)
    const { home: restored } = archToHome(homeToArch(home).arch, home.id)
    expect(restored?.hotspots).toEqual(home.hotspots)
    for (const { view } of home.hotspots ?? []) if (view) {
      expect(restored?.views.find(({ id }) => id === view)).toEqual(home.views.find(({ id }) => id === view))
    }
  })

  it('sanitizes imported metadata and only loads local or raster data images', () => {
    const { levels } = homes[0]
    const spot: HotspotSpec = { id: 'link', level: levels[0].id, position: [1, 2, 3], title: 'Info', body: '', kind: 'link' }
    expect(readHotspots([null, { ...spot, level: 'missing' }, { ...spot, position: [1, Infinity, 2] },
      { ...spot, room: 'missing', link: 'javascript:alert(1)', image: '//something.test/photo.jpg' }, spot], levels)).toEqual([spot])
    expect(hotspotImage('/assets/images/terrace.webp')).toBe('./assets/images/terrace.webp')
    expect(hotspotImage('data:image/png;base64,YQ==')).toBe('data:image/png;base64,YQ==')
    expect(hotspotImage('../assets/terrace.webp')).toBeUndefined()
    expect(hotspotLink('https://example.com/')).toBe('https://example.com/')
  })

  it('depth-fades distant anchors and rejects occluded, off-camera and far anchors', () => {
    expect(hotspotOpacity(10, 0)).toBe(1)
    expect(hotspotOpacity(24, 0)).toBeLessThan(0.45)
    expect(hotspotOpacity(25, 0)).toBe(0)
    expect(hotspotOpacity(2, -1.2)).toBe(0)
    expect(hotspotOpacity(2, 1.2)).toBe(0)
    expect(hotspotOpacity(10, 0, 9.5)).toBe(0)
    expect(hotspotOpacity(10, 0, 9.97)).toBe(1)
  })

  it('exports titles and escaped body text as Sweet Home plan labels', () => {
    const home = homes[0]
    const spot = { ...home.hotspots![0], title: '<Oak & cedar>', body: 'Natural finish' }
    const data = unzipSync(exportSweetHome({ ...home, hotspots: [spot] }))
    const xml = strFromU8(data['Home.xml'])
    expect(xml).toContain('<label id="hotspot-0" level="level-0"')
    expect(xml).toContain('<text>&lt;Oak &amp; cedar&gt;&#10;Natural finish</text>')
  })
})
