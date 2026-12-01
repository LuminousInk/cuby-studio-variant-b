import {
  ACESFilmicToneMapping, MathUtils, PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace,
  Vector3, WebGLRenderer,
} from 'three';
import { makeHouse } from './assembly.js';
import { makeStudio } from './studio.js';

const {clamp, lerp, smoothstep} = MathUtils;
const beats = [
  [0, 'Helical piers', 'The foundation adapts to your soil.'],
  [.085, 'Floor frame and deck', 'The floor frame and deck go down first.'],
  [.21, '4×4 steel columns', 'ASTM A500 structural steel.'],
  [.355, 'Riveted beams', 'Every connection is made the same way.'],
  [.52, 'Every joint checked', 'Each connection is easy to inspect.'],
  [.565, 'A steel roof structure', 'The columns, beams and roof are steel.'],
  [.665, 'Walls and glass', 'A sealed exterior and triple-pane glass.'],
  [.86, 'Your home', 'Your vision, engineered in steel.'],
];

// Each shot stores the azimuth, elevation, distance and the three coordinates of its target.
const shots = [
  [0,    -.63,.48, 7.9, -4.14,.63,2.32],
  [.064, -.56,.51, 11.8,-2.55,.49,1.51],
  [.188, -.58,.70, 19.4,  0,.49,0],
  [.315, -.55,.46, 22.0,  0,1.65,0],
  [.468, -.57,.38, 20.8,  0,1.75,0],
  [.547, -.63,.294, 4.7,-3.60,3.28,3.09],
  [.562, -.59,.290, 5.0,-3.57,3.26,3.03],
  [.635, -.59,.59, 24.4,  0,2.18,.02],
  [.793, -.56,.37, 23.2,  0,2.08,.17],
  [.936, -.54,.204,22.9,  0,1.69,.24],
  [1,    -.50,.172,23.3,  0,1.68,.17],
];

function makeOverlay(figure, canvas, events, reduced) {
  const el = document.createElement('div');
  el.className = 'steel3d' + (reduced ? ' steel3d--static' : '');
  el.innerHTML = '<div class="steel3d__labels"></div><div class="steel3d__beat" aria-live="polite"></div>' +
    '<i class="steel3d__bar" aria-hidden="true"><i></i></i>';
  canvas.setAttribute('aria-hidden', 'true');
  el.prepend(canvas);
  figure.prepend(el);
  const bar = el.querySelector('.steel3d__bar i');
  const caption = el.querySelector('.steel3d__beat');
  const lines = beats.map(([, title, description], i) => {
    const line = document.createElement('p');
    line.className = 'steel3d__say';
    line.innerHTML = '<span class="num"></span><b></b><small></small>';
    line.children[0].textContent = String(i + 1).padStart(2, '0') + ' / 08';
    line.children[1].textContent = title;
    line.children[2].textContent = description;
    line.setAttribute('aria-hidden','true');
    caption.append(line);
    return line;
  });
  const labels = el.querySelector('.steel3d__labels');
  const projected = new Vector3();
  const pins = [
    {position: new Vector3(-3.8,.40,3.10), from:.037, to:.219, up:true, title:'Helical piers',
      detail:'The foundation adapts to your soil, or the home can sit on a slab.'},
    {position: new Vector3(-1.9,1.98,3.10), from:.286, to:.519, title:'4×4 steel frame',
      detail:'Columns and beams of 4-by-4-inch ASTM A500 structural steel.'},
    {position: new Vector3(-3.70,3.52,3.10), from:.468, to:.603, title:'Rivet assembly',
      detail:'Every connection is made the same way and is easy to inspect.'},
  ];
  for (const pin of pins) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pin steel3d__pin' + (pin.up ? ' pin--up' : '');
    button.innerHTML = '<i aria-hidden="true"></i><b></b><span></span>';
    button.children[1].textContent = pin.title;
    button.children[2].textContent = pin.detail;
    button.setAttribute('aria-label', pin.title);
    button.setAttribute('aria-expanded', 'false');
    button.tabIndex = -1;
    button.addEventListener('click', () => {
      const open = !button.classList.contains('is-on');
      for (const {button: other} of pins) {
        other.classList.toggle('is-on', open && other === button);
        other.setAttribute('aria-expanded', String(open && other === button));
      }
    }, {signal: events});
    labels.append(button);
    pin.button = button;
  }
  let beat = -1;
  return {
    el,
    setCaption(progress) {
      bar.style.transform = 'scaleX(' + progress.toFixed(4) + ')';
      let index = beats.length - 1;
      while (progress < beats[index][0]) index--;
      if (index === beat) return -1;
      if (beat >= 0) {
        lines[beat].classList.remove('is-on');
        lines[beat].setAttribute('aria-hidden', 'true');
      }
      beat = index;
      lines[beat].classList.add('is-on');
      lines[beat].removeAttribute('aria-hidden');
      return beat;
    },
    setPins(progress, camera) {
      for (const pin of pins) {
        const {button} = pin;
        projected.copy(pin.position).project(camera);
        const x = (projected.x + 1) * 50, y = (1 - projected.y) * 50;
        const show = progress >= pin.from && progress < pin.to &&
          projected.z < 1 && x > 8 && x < 92 && y > 14 && y < 75;
        if (show) {
          button.style.setProperty('--x', x.toFixed(2) + '%');
          button.style.setProperty('--y', y.toFixed(2) + '%');
          button.classList.toggle('is-left', x > 61);
        }
        if (show === pin.shown) continue;
        pin.shown = show;
        button.classList.toggle('is-shown', show);
        button.tabIndex = show ? 0 : -1;
        button.setAttribute('aria-hidden', String(!show));
        if (!show) {
          button.classList.remove('is-on');
          button.setAttribute('aria-expanded', 'false');
        }
      }
    },
  };
}

function mount(figure, opts = {}) {
  const canvas = document.createElement('canvas');
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = media.matches;
  const phone = window.matchMedia('(max-width: 940px)');
  let renderer;
  try {
    const context = canvas.getContext('webgl2', {antialias:true, alpha:false, powerPreference:'high-performance'});
    if (!context) throw new Error('WebGL2 unavailable');
    renderer = new WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'high-performance'});
  } catch {
    opts.onLost?.();
    return null;
  }

  const events = new AbortController();
  const listen = (target, name, fn) => target.addEventListener(name, fn, {signal: events.signal});
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const camera = new PerspectiveCamera(35,1,.12,130);
  const target = new Vector3();
  let lighting, house;
  try {
    lighting = makeStudio(scene, renderer, phone.matches);
    house = makeHouse(scene, phone.matches);
    if (renderer.getContext().isContextLost()) throw new Error('WebGL context lost during setup');
  } catch {
    disposeScene();
    renderer.dispose();
    opts.onLost?.();
    return null;
  }

  const overlay = makeOverlay(figure, canvas, events.signal, reduced);
  const {el} = overlay;
  let visible = !window.IntersectionObserver, active = false, dead = false;
  let frame = 0, lastTime = 0, width = 0, height = 0, dpr = 0;
  let phoneDpr = 1.5, slowFrames = 0;
  let shadowDirty = true, lastShadow = -Infinity;
  let progress = reduced ? 1 : 0, goal = progress, dirty = true;
  let turn = 0, manual = 0, velocity = 0, drag, hover = false;

  const api = {
    el,
    beats: beats.length,
    setProgress(value) {
      if (dead || reduced || !Number.isFinite(value)) return;
      goal = clamp(value, 0, 1);
      schedule();
    },
    jump(value) {
      if (dead || !Number.isFinite(value)) return;
      goal = progress = reduced ? 1 : clamp(value, 0, 1);
      update();
      dirty = true;
      schedule();
    },
    setActive(value) {
      if (dead) return;
      active = Boolean(value);
      sync();
    },
    destroy() { release(); },
  };

  function update() {
    if (house.update(progress)) shadowDirty = true;
    lighting.update(progress, smoothstep(progress, .80, .976));
    const index = overlay.setCaption(progress);
    if (index !== -1) opts.onBeat?.(index, beats.length);
  }

  function positionCamera() {
    const next = shots.findIndex(([at]) => at > progress);
    const to = shots[next < 0 ? shots.length - 1 : next];
    const from = shots[next < 0 ? shots.length - 2 : Math.max(0,next-1)];
    const t = smoothstep(progress, from[0], to[0]);
    const azimuth = lerp(from[1],to[1],t) + manual + turn;
    const altitude = lerp(from[2],to[2],t);
    const closeUp = Math.max(
      1 - smoothstep(progress, .07, .15),
      smoothstep(progress, .50, .54) * (1 - smoothstep(progress, .56, .607)),
    );
    const phoneFit = lerp(1.16,1.04,closeUp);
    const scale = lerp(phoneFit,.85,smoothstep(camera.aspect, .99, 1.60));
    const distance = lerp(from[3],to[3],t) * scale * Math.max(1, 1 / camera.aspect);
    target.set(lerp(from[4],to[4],t), lerp(from[5],to[5],t), lerp(from[6],to[6],t));
    camera.position.set(
      target.x + distance * Math.cos(altitude) * Math.sin(azimuth),
      target.y + distance * Math.sin(altitude),
      target.z + distance * Math.cos(altitude) * Math.cos(azimuth),
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
    lighting.frame(altitude, camera.fov);
  }

  function canRender() {
    return !dead && !document.hidden && visible && active && width > 0 && height > 0;
  }
  function turning() {
    return !reduced && progress > .989 && !drag && !hover;
  }
  function schedule() {
    if (!frame && canRender()) frame = requestAnimationFrame(tick);
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }
  function sync() {
    if (canRender()) schedule();
    else stop();
  }
  function draw(now) {
    if (shadowDirty && (!phone.matches || now - lastShadow >= 30)) {
      renderer.shadowMap.needsUpdate = true;
      shadowDirty = false;
      lastShadow = now;
    }
    positionCamera();
    overlay.setPins(progress,camera);
    renderer.render(scene,camera);
    dirty = false;
  }

  function tick(now) {
    frame = 0;
    if (!canRender()) return;
    const elapsed = lastTime ? now - lastTime : 1000/60;
    const dt = Math.min(.055, elapsed / 1000);
    lastTime = now;
    if (phone.matches && dpr > 1 && phoneDpr > 1) {
      slowFrames = elapsed > 28 ? slowFrames + 1 : Math.max(0, slowFrames - 3);
      if (slowFrames === 28) {
        phoneDpr -= .25;
        slowFrames = 0;
        resize();
      }
    }
    if (goal !== progress) {
      const delta = goal - progress;
      progress = Math.abs(delta) < .0007 ? goal : progress + delta * (1 - Math.exp(-14 * dt));
      update();
      dirty = true;
    }
    if (turning()) {
      turn = (turn + dt * .115) % (Math.PI * 2);
      dirty = true;
    }
    if (!drag && velocity) {
      manual += velocity * dt;
      velocity *= Math.exp(-5.7 * dt);
      if (Math.abs(velocity) < .022) velocity = 0;
      dirty = true;
    }
    const needsShadow = shadowDirty && (!phone.matches || now - lastShadow >= 30);
    if (dirty || needsShadow) draw(now);
    if (goal !== progress || turning() || (!drag && velocity) || shadowDirty) schedule();
    else lastTime = 0;
  }

  function resize() {
    if (dead) return;
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) {
      width = height = 0;
      stop();
      return;
    }
    const nextDpr = Math.min(window.devicePixelRatio || 1, phone.matches ? phoneDpr : 2);
    if (width === w && height === h && nextDpr === dpr) return;
    width = w; height = h; dpr = nextDpr;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w,h,false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
    sync();
  }

  function disposeScene() {
    house?.dispose();
    lighting?.dispose();
    for (const child of scene.children) {
      if (child.isInstancedMesh) continue;
      child.geometry?.dispose();
      child.material?.dispose();
      child.shadow?.dispose();
    }
  }
  function release() {
    if (dead) return;
    dead = true;
    stop();
    events.abort();
    resizeObserver?.disconnect();
    intersection?.disconnect();
    disposeScene();
    renderer.dispose();
    el.remove();
  }

  const resizeObserver = window.ResizeObserver ? new ResizeObserver(resize) : null;
  const intersection = window.IntersectionObserver ? new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }) : null;
  intersection?.observe(el);
  resizeObserver?.observe(el);
  listen(window, 'resize', resize);
  listen(document, 'visibilitychange', sync);
  listen(media, 'change', () => {
    reduced = media.matches;
    el.classList.toggle('steel3d--static', reduced);
    if (reduced) {
      drag = null;
      velocity = manual = turn = 0;
      api.jump(1);
    }
  });
  listen(el, 'pointerenter', e => { if (e.pointerType === 'mouse') hover = true; });
  listen(el, 'pointerleave', () => { hover = false; schedule(); });
  listen(canvas, 'webglcontextlost', event => {
    event.preventDefault();
    release();
    opts.onLost?.();
  });
  listen(canvas, 'pointerdown', event => {
    if (reduced || !event.isPrimary || event.button !== 0) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, time:performance.now(),
      horizontal:event.pointerType === 'mouse' ? true : null};
    velocity = 0;
    if (drag.horizontal) canvas.setPointerCapture(event.pointerId);
  });
  listen(canvas, 'pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (drag.horizontal === null) {
      if (Math.abs(dx) + Math.abs(dy) < 7) return;
      drag.horizontal = Math.abs(dx) > Math.abs(dy);
      if (drag.horizontal) canvas.setPointerCapture(event.pointerId);
    }
    if (!drag.horizontal) return;
    const now = performance.now();
    const angle = dx * .008;
    manual += angle;
    velocity = clamp(angle / Math.max(.008, (now - drag.time) / 1000), -3.4, 3.4);
    drag.time = now; drag.x = event.clientX; drag.y = event.clientY;
    figure.classList.add('is-turned');
    dirty = true;
    schedule();
  });
  function endDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    if (event.type !== 'pointerup' || performance.now() - drag.time > 105) velocity = 0;
    drag = null;
    schedule();
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) listen(canvas,name,endDrag);

  update();
  resize();
  if (reduced) {
    active = true;
    sync();
  }
  return api;
}

window.CubySteel = { mount };
