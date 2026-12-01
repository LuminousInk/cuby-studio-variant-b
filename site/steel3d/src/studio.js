import {
  DirectionalLight, FogExp2, HemisphereLight, Mesh, MeshLambertMaterial, PlaneGeometry,
  PointLight, ShaderMaterial,
} from 'three';
import { filterMobileShadows, studioEnvironment } from './materials.js';

export function makeStudio(scene, renderer, phone) {
  const environment = studioEnvironment(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = .66;
  scene.fog = new FogExp2('#131a22', .034);
  const key = new DirectionalLight('#fff0d7', 2.57);
  key.position.set(-8.7, 9.4, 6.6);
  key.shadow.camera.left = key.shadow.camera.bottom = -9.75;
  key.shadow.camera.right = key.shadow.camera.top = 9.75;
  key.shadow.camera.near = .5;
  key.shadow.camera.far = 28;
  key.shadow.mapSize.setScalar(phone ? 512 : 1024);
  key.shadow.radius = 2.3;
  key.shadow.bias = -.0003;
  key.shadow.normalBias = .016;
  key.castShadow = true;
  const rim = new DirectionalLight('#b5d2ff', 1.62);
  rim.position.set(4, 5, -8);
  const fill = new HemisphereLight('#d9e3f1', '#635044', .53);
  const interior = new PointLight('#ffb36f', 0, 8, 2);
  interior.position.set(-2.5, 3.03, 1.35);
  const dining = new PointLight('#ffbd80', 0, 7, 2);
  dining.position.set(1.85, 2.95, .1);
  if (phone) interior.position.x = -1.90;
  scene.add(key, rim, fill, interior);
  if (!phone) scene.add(dining);

  const progress = {value:0};
  const ground = new MeshLambertMaterial({color:'#1a2027'});
  ground.onBeforeCompile = shader => {
    if (phone) filterMobileShadows(shader);
    shader.uniforms.uBuild = progress;
    shader.vertexShader = 'varying vec2 floorPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n floorPoint = vec2(position.x, -position.y);',
    );
    shader.fragmentShader = `
      varying vec2 floorPoint;
      uniform float uBuild;

      // A blurred projection of the glazing onto the floor, evaluated at the reflected view ray.
      float glowOnGlass(vec3 origin, vec3 ray, float plane, float axis) {
        vec3 o = mix(origin, origin.zyx, axis);
        vec3 r = mix(ray, ray.zyx, axis);
        float travel = (plane - o.z) / (r.z + (r.z < 0.0 ? -0.0001 : 0.0001));
        vec2 point = o.xy + travel * r.xy;
        float span = mix(2.81, .96, axis);
        float center = mix(-2.82, -.04, axis);
        float aperture = (1.0 - smoothstep(span - .23, span + .35, abs(point.x - center))) *
          smoothstep(.70, 1.47, point.y) * (1.0 - smoothstep(2.69, 3.72, point.y));
        return step(0.0, travel) * aperture * exp(-travel * .28);
      }
    ` + shader.fragmentShader.replace(
      '#include <color_fragment>', `
        #include <color_fragment>
        vec2 p = floorPoint;
        vec2 cell = abs(fract(p / .8 + .5) - .5);
        vec2 line = 1.0 - smoothstep(vec2(0.), max(fwidth(p) / .8 * 1.2, vec2(.012)), cell);
        float fade = 1.0 - smoothstep(4., 13., length(p * vec2(.82, 1.0)));
        vec2 sweep = (p + vec2(2.8, -1.9)) * vec2(.084, .145);
        float floorGlow = exp(-dot(sweep, sweep));
        float under = (1.0 - smoothstep(-1.6, 1.1, max(abs(p.x) - 5.10, abs(p.y) - 2.83)));
        vec2 support = abs(p - clamp(round(p / vec2(1.9, 3.1)), vec2(-3., -1.), vec2(3., 1.)) * vec2(1.9, 3.1));
        float contact = exp(-dot(support, support) * 22.);
        diffuseColor.rgb *= (.54 + .79 * floorGlow) * (1. - contact * .39 - under * .32 * smoothstep(.09, .24, uBuild));
        diffuseColor.rgb += vec3(.0023, .0037, .0050) * max(line.x,line.y) * fade * (1. - under * .67);
        vec2 corner = abs(abs(p) - vec2(6.11,3.57));
        float trace = max(
          (1. - smoothstep(.012,.028,corner.x)) * (1. - smoothstep(.30,.47,corner.y)),
          (1. - smoothstep(.012,.028,corner.y)) * (1. - smoothstep(.30,.47,corner.x))
        );
        diffuseColor.rgb += vec3(.13,.029,.008) * trace * (1. - smoothstep(.44,.86,uBuild));
        if (uBuild > .84) {
          vec2 edge = abs(p - vec2(.0, .29)) - vec2(6.43,4.28);
          float displayContact = exp(-length(max(edge,vec2(0.0))) * 6.2);
          diffuseColor.rgb *= 1.0 - .51 * displayContact * smoothstep(.86,.94,uBuild);
          vec3 origin = vec3(p.x, 0.0, p.y);
          vec3 ray = normalize(origin - cameraPosition);
          ray.y = -ray.y;
          float reflection = max(glowOnGlass(origin, ray, 3.17, 0.0), glowOnGlass(origin, ray, -5.76, 1.0));
          totalEmissiveRadiance += vec3(.052, .029, .016) * reflection * (1.0 - under) * smoothstep(.84, .96, uBuild);
        }
      `);
  };
  const stage = new Mesh(new PlaneGeometry(250, 250), ground);
  stage.rotation.x = -Math.PI / 2;
  stage.receiveShadow = true;
  stage.renderOrder = 100;
  scene.add(stage);

  // Blend the lighting sweep into the stage fog wherever the horizon enters the shot.
  const horizon = {value:1};
  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthWrite:false,
    uniforms:{ horizon, ink:{value:scene.fog.color} },
    vertexShader:`varying vec2 uvPoint;
      void main() { uvPoint = uv; gl_Position = vec4(position.xy, 1., 1.); }`,
    fragmentShader:`varying vec2 uvPoint;
      uniform float horizon;
      uniform vec3 ink;
      void main(){
        vec2 offset = (uvPoint - vec2(.36,.36)) * vec2(1.9,2.7);
        float glow = exp(-dot(offset,offset) * 2.2);
        vec3 backdrop = mix(vec3(.004,.006,.011),vec3(.018,.027,.041),glow);
        float blend = smoothstep(.12,.26,abs(uvPoint.y-horizon));
        gl_FragColor = vec4(mix(ink,backdrop,blend),1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = 101;
  scene.add(sky);

  return {
    frame(altitude, fov) {
      horizon.value = .5 + .5 * Math.tan(altitude) / Math.tan(fov * Math.PI / 360);
    },
    update(p, finish) {
      progress.value = p;
      key.intensity = 2.57 - .47 * finish;
      scene.environmentIntensity = .66 - .17 * finish;
      interior.intensity = (phone ? 49 : 40) * finish;
      dining.intensity = 31 * finish;
    },
    dispose() { environment.dispose(); },
  };
}
