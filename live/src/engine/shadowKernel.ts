import { ShaderChunk } from 'three'

// Three r187 uses per-pixel noise to rotate PCF taps. A fixed tent kernel keeps
// sun patches smooth on moving frames, when temporal accumulation is disabled.
const source = ShaderChunk.shadowmap_pars_fragment
const patched = source.replace(
  /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;[\s\S]*?\) \* 0\.2;/,
  `vec2 st = radius * 0.5 + texelSize * 0.75;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy, shadowCoord.z ) ) * 4.0 +
					( texture( shadowMap, vec3( shadowCoord.xy + vec2( st.x, 0.0 ), shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - vec2( st.x, 0.0 ), shadowCoord.z ) ) +
					  texture( shadowMap, vec3( shadowCoord.xy + vec2( 0.0, st.y ), shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - vec2( 0.0, st.y ), shadowCoord.z ) ) ) * 2.0 +
					texture( shadowMap, vec3( shadowCoord.xy + st, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - st, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( st.x, - st.y ), shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy + vec2( - st.x, st.y ), shadowCoord.z ) )
				) * ( 1.0 / 16.0 );`,
)
if (import.meta.env.DEV && patched === source) throw new Error('The 2D PCF shadow shader patch did not apply.')
ShaderChunk.shadowmap_pars_fragment = patched
