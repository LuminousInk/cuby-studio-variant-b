import {
  CanvasTexture, Color, DataTexture, DoubleSide, EquirectangularReflectionMapping, FloatType,
  MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, RepeatWrapping, RGBAFormat, ShaderChunk, SRGBColorSpace,
} from 'three';

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function texture(width, height, pixel, color = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (x + y * width) * 4;
      const [r, g, b] = pixel(x, y);
      image.data[i] = r;
      image.data[i+1] = g;
      image.data[i+2] = b;
      image.data[i+3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const map = new CanvasTexture(canvas);
  if (color) map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

function timberGrain() {
  const random = randomSource(1729);
  const width = 96, height = 384;
  const fibers = Array.from({length: width}, () => random() * 20 - 10);
  return texture(width, height, (x, y) => {
    const u = x / width, v = y / height;
    const warp = u + .011 * Math.sin(v * Math.PI * 2 + u * 5) + .006 * Math.sin(v * 14 - u * 9);
    const rings = Math.sin(warp * 64 + Math.sin(warp * 18) * 1.4);
    const bands = 7 * Math.sin(warp * 20 + 1.6) + 4 * Math.sin(warp * 46);
    const pores = -8 * Math.pow(.5 + .5 * rings, 11);
    const grain = bands + pores + fibers[x] * .60 + (random() - .5) * 6;
    return [178 + grain, 131 + grain * .85, 94 + grain * .71];
  }, true);
}

// r187 uses five rotated, bilinearly filtered depth comparisons. On phone three
// fixed comparisons keep the penumbra without per-pixel trigonometry.
export function filterMobileShadows(shader) {
  const source = ShaderChunk.shadowmap_pars_fragment.replace(
    /\/\/ Hardware PCF[\s\S]*?\) \* 0\.2;/,
    `vec2 texel = shadowRadius / shadowMapSize;
     shadow = (
       texture(shadowMap, vec3(shadowCoord.xy + vec2(0., .58) * texel, shadowCoord.z)) +
       texture(shadowMap, vec3(shadowCoord.xy + vec2(.50, -.29) * texel, shadowCoord.z)) +
       texture(shadowMap, vec3(shadowCoord.xy + vec2(-.50, -.29) * texel, shadowCoord.z))
     ) / 3.0;`,
  );
  shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>', source);
}

export function makeMaterials(phone) {
  const random = randomSource(64101);
  const rough = texture(96, 160, (x, y) => {
    const v = 218 + 11 * Math.sin(x * 1.1 + Math.sin(y * .08)) + 13 * Math.sin(x * .47) + 13 * random();
    return [v,v,v];
  });
  const galvanized = texture(96, 144, (x, y) => {
    // Slightly irregular zinc crystals over fine directional brushing.
    const gx = x / 12, gy = y / 12;
    let distance = Infinity, tint = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = Math.floor(gx) + i, cy = Math.floor(gy) + j;
      const hash = Math.imul(cx + 31, 1720413743) ^ Math.imul(cy + 53, 46572379);
      const ox = (hash & 255) / 255, oy = ((hash >>> 9) & 255) / 255;
      const d = (cx + ox - gx) ** 2 + (cy + oy - gy) ** 2;
      if (d < distance) {
        distance = d;
        tint = (hash >>> 18) & 31;
      }
    }
    const value = 225 + tint * .72 + Math.sin(x * 1.6) * 2 + random() * 5;
    return [value, value, value + 1];
  }, true);
  const wood = timberGrain();
  const grainHeight = texture(64, 128, (x, y) => {
    const grain = 127 + 21 * Math.sin(x * 1.7 + Math.sin(y * .025) * .72) + random() * 17;
    return [grain, grain, grain];
  });
  const concretePores = texture(64, 64, (x, y) => {
    const value = 133 + Math.sin(x * .41) * Math.sin(y * .55) * 12 + (random() - .5) * 27;
    return [value, value, value];
  });
  const plywood = texture(96, 192, (x, y) => {
    const u = x / 96, v = y / 192;
    const grain = 2.4 * Math.sin(u * 139 + Math.sin(v * 6) * .26) +
      3.7 * Math.sin(u * 55 + Math.sin(v * Math.PI * 2) * .42) + (random() - .5) * 5;
    return [161 + grain, 140 + grain, 116 + grain];
  }, true);
  const make = (color, metalness, roughness, extra) => {
    const material = new MeshStandardMaterial({color, metalness, roughness, ...extra});
    if (phone) material.onBeforeCompile = filterMobileShadows;
    return material;
  };
  const galv = (color, extra) => make(color, .95, .47, { map: galvanized, roughnessMap: rough, ...extra });

  const glass = make('#a9c3ce', .86, .105, {
    transparent: true, depthWrite: false, opacity: .27, envMapIntensity: 1.14,
  });
  // Grazing reflections strengthen while the head-on view keeps the room legible.
  glass.onBeforeCompile = shader => {
    if (phone) filterMobileShadows(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float fresnel = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
      vec3 reflectedRay = transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float softbox = exp(-pow(abs(reflectedRay.y + .17) * 9.3, 6.0) -
                            pow(abs(reflectedRay.x - .36) * 2.25, 6.0));
      diffuseColor.a = opacity + .44 * fresnel + .12 * softbox;
      outgoingLight += vec3(.145, .205, .225) * softbox;
      outgoingLight += vec3(.046, .074, .094) * (.11 + fresnel);
      #include <opaque_fragment>
    `);
  };

  return {
    steel: galv('#a4b0b9', {vertexColors: true, bumpMap: rough, bumpScale: .0025}),
    plates: galv('#9aa8b1', {vertexColors: true}),
    bolt: galv('#dce1df'),
    shaft: galv('#8b99a1'),
    deck: galv('#94a2aa', {side: DoubleSide}),
    joist: galv('#8f9ba1', {vertexColors: true}),
    concrete: make('#8a8580', .08, .91, {roughnessMap: rough, vertexColors: true}),
    foundation: make('#53585a', .05, .89, {vertexColors: true, bumpMap: concretePores, bumpScale: .038}),
    foundationEdge: make('#30383b', .24, .64, {vertexColors: true}),
    liner: make('#a29e8e', .06, .88, {vertexColors: true}),
    insulation: make('#b8a787', .02, .92, {vertexColors: true}),
    cladding: make('#eee0cb', .03, .76, {map: wood, bumpMap: grainHeight, bumpScale: .008, vertexColors: true}),
    soffit: make('#ceac92', .03, .78, {map: wood, vertexColors: true, side: DoubleSide}),
    subfloor: make('#ccc1aa', .04, .84, {map: plywood, vertexColors: true}),
    floor: make('#d4c9ae', .04, .76, {map: wood, vertexColors: true}),
    roof: make('#434e54', .59, .46, {roughnessMap: rough, vertexColors: true}),
    roofEdges: make('#2b363d', .57, .4, {roughnessMap: rough, vertexColors: true}),
    frame: make('#252928', .46, .38, {vertexColors: true}),
    flashing: make('#3c4545', .64, .43, {vertexColors: true}),
    glass,
    plaster: make('#d1cabc', .02, .89, {vertexColors: true}),
    textile: make('#c5beaa', .01, .96, {vertexColors: true}),
    darkTextile: make('#777974', .01, .96, {vertexColors: true}),
    curtain: make('#b8af9b', 0, .93, {vertexColors: true}),
    foliage: make('#56634c', 0, .76, {vertexColors: true}),
    foliageTips: make('#697954', 0, .69, {vertexColors: true}),
    accent: new MeshBasicMaterial({color:'#fb762a', toneMapped:false}),
    light: new MeshBasicMaterial({color: new Color(1.6, .97, .47)}),
  };
}

export function studioEnvironment(renderer) {
  const width = 256, height = 128;
  const data = new Float32Array(width * height * 4);
  const lights = [
    { azimuth: -1.08, altitude: .57, width: .43, height: .45, rgb: [3.45, 2.91, 2.4] },
    { azimuth: 1.12, altitude: .37, width: .41, height: .68, rgb: [1.73, 2.16, 2.72] },
    { azimuth: 2.7, altitude: .54, width: .35, height: .80, rgb: [1.3, 1.64, 2.28] },
    { azimuth: -.07, altitude: 1.19, width: 1.55, height: .25, rgb: [2.21, 2.22, 2.3] },
  ];
  for (let y = 0; y < height; y++) {
    const altitude = (y + .5) / height * Math.PI - Math.PI / 2;
    for (let x = 0; x < width; x++) {
      const azimuth = (x + .5) / width * Math.PI * 2 - Math.PI;
      const i = (y * width + x) * 4;
      const base = .10 + Math.max(0, Math.sin(altitude)) * .14;
      data.set([base * .80, base * .92, base, 1], i);
      for (const light of lights) {
        const da = Math.atan2(Math.sin(azimuth - light.azimuth), Math.cos(azimuth - light.azimuth));
        const dh = altitude - light.altitude;
        const weight = Math.exp(-Math.pow(da / light.width, 6) - Math.pow(dh / light.height, 6));
        for (let c = 0; c < 3; c++) data[i+c] += light.rgb[c] * weight;
      }
    }
  }
  const environment = new DataTexture(data, width, height, RGBAFormat, FloatType);
  environment.mapping = EquirectangularReflectionMapping;
  environment.needsUpdate = true;
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(environment);
  pmrem.dispose();
  environment.dispose();
  return target;
}
