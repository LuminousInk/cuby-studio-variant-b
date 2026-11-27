// Adapted from realism-effects src/ssgi/shader/ssgi.frag (MIT, 0beqz).
// Keep its nonuniform march and binary refinement; use composer depth and reject
// off-screen, near-plane, and discontinuous hits before sampling scene color.
vec2 projectRay(vec3 p) {
  vec4 clip = projection * vec4(p, 1.0);
  return clip.xy / clip.w * 0.5 + 0.5;
}

vec2 marchReflection(vec3 dir, vec3 hitPos, out float travel) {
  const int steps = 36;
  const int refineSteps = 5;
  const float rayDistance = 12.0;
  const float thickness = 0.22;
  vec3 stepDir = dir * (rayDistance / float(steps));
  travel = 0.0;

  for (int i = 1; i <= steps; i++) {
    float offset = float(i) - 0.5;
    float stride = 1.0 - exp(-0.25 * offset * offset);
    vec3 previous = hitPos;
    hitPos += stepDir * stride;
    travel += length(hitPos - previous);

    if (hitPos.z >= -cameraNear) break;
    vec2 uv = projectRay(hitPos);
    if (any(lessThanEqual(uv, vec2(0.0))) || any(greaterThanEqual(uv, vec2(1.0)))) break;

    float difference = viewDepth(textureLod(sceneDepth, uv, 0.0).r) - hitPos.z;
    if (difference >= 0.0 && difference < thickness) {
      vec3 front = previous;
      vec3 back = hitPos;
      for (int j = 0; j < refineSteps; j++) {
        vec3 middle = mix(front, back, 0.5);
        float surfaceZ = viewDepth(textureLod(sceneDepth, projectRay(middle), 0.0).r);
        if (surfaceZ >= middle.z) back = middle;
        else front = middle;
      }
      uv = projectRay(back);
      if (abs(viewDepth(textureLod(sceneDepth, uv, 0.0).r) - back.z) < thickness * 0.5) return uv;
    }
  }

  return vec2(-1.0);
}
