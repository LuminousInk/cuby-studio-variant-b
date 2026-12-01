import { expect, it } from 'vitest'
import { ShaderChunk } from 'three'
import './shadowKernel'

it('replaces only the per-pixel rotation in the built 2D PCF shader', () => {
  const shader = ShaderChunk.shadowmap_pars_fragment
  const pcf = shader.slice(shader.indexOf('float getShadow('), shader.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )'))
  expect(pcf).toContain(') * ( 1.0 / 16.0 );')
  expect(pcf).not.toContain('interleavedGradientNoise( gl_FragCoord.xy )')
  expect(shader).toContain('float getPointShadow(')
  expect(shader).toContain('vogelDiskSample( i, 5, phi )')
})

it('skips the direct BRDF for point lights outside their range', () => {
  const pointLights = ShaderChunk.lights_fragment_begin.split('getPointLightInfo(')[1]?.split('#pragma unroll_loop_end')[0]
  expect(pointLights).toContain('if ( directLight.visible ) { RE_Direct(')
})
