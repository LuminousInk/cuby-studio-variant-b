import '../test/domStub'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MaterialLibrary, INTERIOR_PALETTES } from './materials'
import { HOMES } from '../model/homes/all'
import { golden } from '../test/golden'

// Every material's look-defining parameters (colours, PBR values, texture files and tiling) must stay the same
// through refactors of materials.ts, for the default library and after each home's finishes / interior palette.
const r4 = (v: number) => Math.round(v * 1e4) / 1e4
function tex(t: THREE.Texture | null | undefined): unknown {
  if (!t) return null
  const src = String((t.image as { src?: string } | undefined)?.src ?? '').replace(/^.*?assets\//, '')
  return { src: src || `${t.constructor.name}:${(t.image as { width?: number })?.width ?? 0}`, repeat: t.repeat.toArray().map(r4), offset: t.offset.toArray().map(r4), rot: r4(t.rotation), cs: t.colorSpace, wrap: [t.wrapS, t.wrapT] }
}
function mat(m: THREE.Material): unknown {
  const s = m as unknown as Record<string, unknown>
  const out: Record<string, unknown> = { type: m.type, side: m.side, transparent: m.transparent, opacity: r4(m.opacity), alphaTest: r4(m.alphaTest), custom: m.onBeforeCompile.toString().includes('shader') || m.onBeforeCompile.toString().includes('sh.') }
  for (const k of ['color', 'emissive', 'sheenColor', 'specularColor', 'attenuationColor']) if ((s[k] as THREE.Color)?.isColor) out[k] = (s[k] as THREE.Color).getHexString()
  for (const k of ['roughness', 'metalness', 'envMapIntensity', 'emissiveIntensity', 'aoMapIntensity', 'transmission', 'thickness', 'ior', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'specularIntensity', 'polygonOffsetFactor']) if (typeof s[k] === 'number') out[k] = r4(s[k] as number)
  for (const k of ['flatShading', 'vertexColors', 'polygonOffset', 'depthWrite']) if (typeof s[k] === 'boolean') out[k] = s[k]
  if ((s.normalScale as THREE.Vector2)?.isVector2) out.normalScale = (s.normalScale as THREE.Vector2).toArray().map(r4)
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap']) if (s[k]) out[k] = tex(s[k] as THREE.Texture)
  return out
}
function snapshot(lib: MaterialLibrary): unknown {
  const arch: Record<string, unknown> = {}
  for (const k of Object.keys(lib.m).sort()) arch[k] = mat(lib.m[k as keyof typeof lib.m])
  const f = lib.furn() as unknown as Record<string, THREE.Material>
  const furn: Record<string, unknown> = {}
  for (const k of Object.keys(f).sort()) furn[k] = mat(f[k])
  return { arch, furn }
}

describe('materials golden', () => {
  it('default library unchanged', () => { expect(golden('materials-default', snapshot(new MaterialLibrary()))).toEqual([]) })
  for (const spec of HOMES) {
    it(`${spec.id} finishes unchanged`, () => {
      const lib = new MaterialLibrary()
      lib.applyFinishes(spec.finishes)
      expect(golden(`materials-${spec.id}`, snapshot(lib))).toEqual([])
    })
  }
  it('interior palettes unchanged', () => {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(INTERIOR_PALETTES)) { const lib = new MaterialLibrary(); lib.applyInterior(key); out[key] = snapshot(lib) }
    expect(golden('materials-interiors', out)).toEqual([])
  })
})

it('customizes the corrugated roof and restores its authored finish', () => {
  const { finishes } = HOMES.find(({ id }) => id === 'desert-694')!
  const lib = new MaterialLibrary()
  const corrugated = lib.m.roofCorrugated
  const authored = mat(corrugated)

  lib.applyFinishes({ ...finishes, roof: 'charcoal' }, {}, finishes.roof)
  expect(mat(corrugated)).toMatchObject({ color: '2a2c2e', roughness: 0.58, metalness: 0.15 })

  lib.applyFinishes(finishes, {}, finishes.roof)
  expect(mat(corrugated)).toEqual(authored)
})
