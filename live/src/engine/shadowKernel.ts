import { ShaderChunk } from 'three'

// Three r187 uses per-pixel noise to rotate PCF taps. A fixed tent kernel keeps
// sun patches smooth on moving frames, when temporal accumulation is disabled.
const source = ShaderChunk.shadowmap_pars_fragment
const patched = source.replace('vec2 radius = shadowRadius * texelSize;', `
  bool fastKernel = abs(shadowRadius) > 16.0;
  if (fastKernel) shadowRadius -= sign(shadowRadius) * 16.0;
  vec2 radius = shadowRadius * texelSize;`).replace(
  /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;[\s\S]*?\) \* 0\.2;/,
  `if ( shadowRadius < 0.0 ) {
                    // A separable five-tap tent with overlapping bilinear
                    // comparison samples for the low, wide LA sun.
                    vec2 stepSize = texelSize * ( -shadowRadius * 0.20 + 0.25 );
                    shadow = 0.0;
                    if (fastKernel) {
                        for (int y = -1; y <= 1; ++y) {
                            for (int x = -1; x <= 1; ++x) {
                                vec2 tap = vec2(float(x), float(y)) * stepSize * (4.0 / 3.0);
                                shadow += texture(shadowMap, vec3(shadowCoord.xy + tap, shadowCoord.z));
                            }
                        }
                        shadow *= 1.0 / 9.0;
                    } else {
                        for (int y = -2; y <= 2; ++y) {
                            for (int x = -2; x <= 2; ++x) {
                                float weight = (3.0 - abs(float(x))) * (3.0 - abs(float(y)));
                                vec2 tap = vec2(float(x), float(y)) * stepSize;
                                shadow += weight * texture(shadowMap, vec3(shadowCoord.xy + tap, shadowCoord.z));
                            }
                        }
                        shadow *= 1.0 / 81.0;
                    }
                } else if (fastKernel) {
                    vec2 st = radius * 0.25 + texelSize * 0.375;
                    shadow = (
                        texture(shadowMap, vec3(shadowCoord.xy + st, shadowCoord.z)) +
                        texture(shadowMap, vec3(shadowCoord.xy - st, shadowCoord.z)) +
                        texture(shadowMap, vec3(shadowCoord.xy + vec2(st.x, -st.y), shadowCoord.z)) +
                        texture(shadowMap, vec3(shadowCoord.xy + vec2(-st.x, st.y), shadowCoord.z))
                    ) * 0.25;
                } else {
				vec2 st = radius * 0.5 + texelSize * 0.75;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy, shadowCoord.z ) ) * 4.0 +
					( texture( shadowMap, vec3( shadowCoord.xy + vec2( st.x, 0.0 ), shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - vec2( st.x, 0.0 ), shadowCoord.z ) ) +
					  texture( shadowMap, vec3( shadowCoord.xy + vec2( 0.0, st.y ), shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - vec2( 0.0, st.y ), shadowCoord.z ) ) ) * 2.0 +
					texture( shadowMap, vec3( shadowCoord.xy + st, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - st, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( st.x, - st.y ), shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy + vec2( - st.x, st.y ), shadowCoord.z ) )
				) * ( 1.0 / 16.0 );
                }`,
)
if (import.meta.env.DEV && patched === source) throw new Error('The 2D PCF shadow shader patch did not apply.')
ShaderChunk.shadowmap_pars_fragment = patched

// A negative decay selects a shaded practical and encodes its near radius.
// The fabric passes a little lateral light. The openings send most of the
// light down and some toward the ceiling, with inverse-square falloff.
ShaderChunk.lights_pars_begin = ShaderChunk.lights_pars_begin
  .replace(
    '1.0 / max( pow( lightDistance, decayExponent ), 0.01 )',
    '1.0 / ( decayExponent < 0.0 ? pow2( max( lightDistance, -decayExponent ) ) : max( pow( lightDistance, decayExponent ), 0.01 ) )',
  )
  .replace(
    'float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );',
    `float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
    if ( spotLight.decay < 0.0 ) {
      float down = dot( light.direction, viewMatrix[1].xyz );
      if (spotLight.decay > -0.18) {
        float lower = smoothstep(0.08, 0.66, down);
        float upper = 0.14 * smoothstep(0.62, 0.97, -down);
        float inward = mix(0.04, 1.0, smoothstep(-0.28, 0.50, angleCos));
        float vertical = 0.62 * smoothstep(0.84, 0.995, abs(down));
        spotAttenuation = mix(0.044, 1.0, lower + upper) * max(inward, vertical);
      } else {
        // A linen drum transmits across its sides. The diffuse lobes extend
        // well past the cone edges and the lower opening has a baffle.
        float lower = max(down, 0.0);
        float upper = max(-down, 0.0);
        float wash = 0.115 + 0.17 * lower + 0.15 * upper * upper;
        float inward = mix(0.54, 1.0, smoothstep(-0.65, 0.72, angleCos));
        spotAttenuation = wash * inward;
      }
    }`,
  )
  .replace(
    /(void get(?:Point|Spot)LightInfo\( const in (?:Point|Spot)Light (pointLight|spotLight),[^\n]+\{)/g,
    `$1
    if ( $2.color == vec3( 0.0 ) ) {
      light.color = vec3( 0.0 );
      light.direction = vec3( 0.0, 0.0, 1.0 );
      light.visible = false;
      return;
    }`,
  )

// A small-radius practical covers only a fraction of the image. Skip the
// point and spot BRDFs outside that radius, and skip LTC for empty window slots.
const directLighting = ShaderChunk.lights_fragment_begin.replace(
  /(get(?:Point|Spot)LightInfo\( (?:point|spot)Light, geometryPosition, directLight \);[\s\S]*?)(RE_Direct\( [^\n]+\);)/g,
  '$1if ( directLight.visible ) { $2 }',
).replace(
  /RE_Direct_RectArea\( rectAreaLight, [^\n]+\);/,
  'if ( rectAreaLight.color != vec3( 0.0 ) ) { $& }',
)
// A second directional shadow is a larger receiver region for the same sun. Keep the
// tight map at the house and blend over its last few texels before it clips.
const directionalShadow = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;'
const cascaded = directLighting.replace(directionalShadow, `
  #if NUM_DIR_LIGHT_SHADOWS == 2
    if (directLight.visible && receiveShadow) {
      float sunShadow = 1.0;
      vec3 nearCoord = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
      float edge = max(abs(nearCoord.x - 0.5), abs(nearCoord.y - 0.5));
      bool useFar = directionalLightShadows[1].shadowIntensity > 0.0;
      float blend = useFar ? smoothstep(0.46, 0.495, edge) : 0.0;
      if (blend < 1.0) sunShadow = getShadow(directionalShadowMap[0],
        directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity,
        directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[0]);
      if (blend > 0.0) {
        DirectionalLightShadow farShadow = directionalLightShadows[1];
        float farSample = getShadow(directionalShadowMap[1], farShadow.shadowMapSize, farShadow.shadowIntensity,
          farShadow.shadowBias, farShadow.shadowRadius, vDirectionalShadowCoord[1]);
        sunShadow = mix(sunShadow, farSample, blend);
      }
      directLight.color *= sunShadow;
    }
  #else
    ${directionalShadow}
  #endif
`).replace(
  /(\t\tdirectionalLight = directionalLights\[ i \];[\s\S]*?)(\n\t}\n\t#pragma unroll_loop_end)/,
  `#if NUM_DIR_LIGHT_SHADOWS != 2 || UNROLLED_LOOP_INDEX == 0
$1
#endif$2`,
)
if (import.meta.env.DEV && cascaded === directLighting) throw new Error('The directional shadow shader patch did not apply.')
ShaderChunk.lights_fragment_begin = cascaded
