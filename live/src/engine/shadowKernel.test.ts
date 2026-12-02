import { expect, it } from 'vitest'
import { ShaderChunk } from 'three'
import './shadowKernel'
import { withoutWindowLighting } from './materials'

it('replaces only the per-pixel rotation in the built 2D PCF shader', () => {
  const shader = ShaderChunk.shadowmap_pars_fragment
  const pcf = shader.slice(shader.indexOf('float getShadow('), shader.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )'))
  expect(pcf).toContain(') * ( 1.0 / 16.0 );')
  expect(pcf).not.toContain('interleavedGradientNoise( gl_FragCoord.xy )')
  expect(shader).toContain('float getPointShadow(')
  expect(shader).toContain('vogelDiskSample( i, 5, phi )')
})

it.each(['Point', 'Spot'])('skips %s light shading for inactive slots and pixels outside their range', (kind) => {
  const light = kind.toLowerCase() + 'Light'
  const info = ShaderChunk.lights_pars_begin.split(`void get${kind}LightInfo(`)[1]
  expect(info?.split('vec3 lVector')[0]).toContain(`if ( ${light}.color == vec3( 0.0 ) )`)
  const loop = ShaderChunk.lights_fragment_begin.split(`get${kind}LightInfo(`)[1]?.split('#pragma unroll_loop_end')[0]
  expect(loop).toContain('if ( directLight.visible ) { RE_Direct(')
})

it('skips empty window slots indoors and disables the LTC loop outdoors', () => {
  const lights = ShaderChunk.lights_fragment_begin
  expect(lights).toContain('if ( rectAreaLight.color != vec3( 0.0 ) ) { RE_Direct_RectArea(')
  expect(withoutWindowLighting(lights)).not.toContain('RE_Direct_RectArea(')
})
