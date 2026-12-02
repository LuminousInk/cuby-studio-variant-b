// Aspen static studio: scroll-scrubbed construction hero (canvas frames) + room/style cycler (static images).
const $ = (s) => document.querySelector(s)
const data = await (await fetch('assets.json')).json()
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

/* ---------------- hero: canvas frame scrub ---------------- */
const hero = $('#hero'), canvas = $('#heroCanvas'), ctx = canvas.getContext('2d', { alpha: false })
const set = data.hero[innerWidth < 760 ? 'mobile' : 'desktop']
const frames = new Array(set.count), loaded = new Uint8Array(set.count)
const url = (i) => `${set.dir}/${String(i + 1).padStart(set.pad, '0')}.${set.ext}`
function load(i) {
  if (i < 0 || i >= set.count || frames[i]) return
  const im = new Image(); im.decoding = 'async'; im.onload = () => { loaded[i] = 1; dirty = true }
  im.src = url(i); frames[i] = im
}
let dirty = true, target = 0, shown = -1
// progressive: first frame, then every 8th, then the rest
load(0); for (let i = 8; i < set.count; i += 8) load(i); load(set.count - 1)
typeof requestIdleCallback === 'function' ? requestIdleCallback(() => { for (let i = 1; i < set.count; i++) load(i) }) : setTimeout(() => { for (let i = 1; i < set.count; i++) load(i) }, 600)

function fit() {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); dirty = true }
}
function draw() {
  let i = Math.min(set.count - 1, Math.max(0, Math.round(target)))
  let j = i; while (j >= 0 && !loaded[j]) j--          // nearest earlier loaded frame
  if (j < 0) { j = i; while (j < set.count && !loaded[j]) j++ }
  if (j >= set.count || j < 0) return
  const im = frames[j], cw = canvas.width, ch = canvas.height
  const s = Math.max(cw / im.naturalWidth, ch / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s
  ctx.drawImage(im, (cw - w) / 2, (ch - h) / 2, w, h); shown = i
}
const capTitle = $('#capTitle'), capBody = $('#capBody'), capNum = $('#capNum'), capTotal = $('#capTotal'), prog = $('#heroProg')
const stages = data.stages; capTotal.textContent = String(stages.length).padStart(2, '0')
let capIdx = -1
function caption(p) {
  // stage k is "current" while the scrub is inside clip k-1..k (stage 0 before the first clip starts to move)
  const f = p * (set.count - 1)
  let k = 0; for (let b = 0; b < set.beats.length; b++) if (f >= set.beats[b].start + (set.beats[b].end - set.beats[b].start) * 0.55) k = b + 1
  if (k !== capIdx) {
    capIdx = k; const s = k === 0 ? stages[0] : set.beats[k - 1]
    capTitle.textContent = s.title; capBody.textContent = s.body; capNum.textContent = String(k + 1).padStart(2, '0')
  }
}
function onScroll() {
  const r = hero.getBoundingClientRect(), span = hero.offsetHeight - innerHeight
  const p = Math.min(1, Math.max(0, -r.top / span))
  target = p * (set.count - 1); prog.style.width = `${p * 100}%`; caption(p)
  $('#heroHint').style.opacity = p > 0.02 ? 0 : 1; dirty = true
}
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', () => { fit(); onScroll() })
fit(); onScroll()
;(function loop() { if (dirty) { dirty = false; fit(); draw() } requestAnimationFrame(loop) })()
if (data.placeholder) $('#phTag').hidden = false

/* ---------------- rooms: static image cycler ---------------- */
const rooms = data.rooms, styles = data.styles
const tabs = $('#roomTabs'), chips = $('#chips'), stage = $('#stage'), imgA = $('#imgA'), imgB = $('#imgB')
const axesEl = $('#axes'), layers = $('#layers'), sel = {}, note = $('#styleNote'), count = $('#count')
let room = 0, style = 0, finish = null, front = imgA, timer = null

const mk = (tag, props = {}, kids = []) => Object.assign(document.createElement(tag), props, { })
rooms.forEach((r, i) => {
  const b = mk('button', { textContent: r.name, type: 'button' }); b.setAttribute('role', 'tab'); b.onclick = () => { room = i; finish = null; render() }; tabs.append(b)
})
styles.forEach((s, i) => {
  const b = mk('button', { type: 'button' }); b.innerHTML = `<b></b><span></span>`; b.querySelector('b').textContent = s.name; b.querySelector('span').textContent = s.tagline
  b.setAttribute('role', 'radio'); b.onclick = () => { style = i; finish = null; render(); stopCycle() }; chips.append(b)
})
function current() {
  const r = rooms[room], s = styles[style]
  return r.images[s.id]
}
function preload(src) { if (src) { const i = new Image(); i.src = src } }
function show(src, ph) {
  if (!src) return
  const back = front === imgA ? imgB : imgA
  back.onload = () => { stage.classList.toggle('swap'); front = back }
  back.src = src
  if (back.complete && back.naturalWidth) { back.onload() }
  $('#stagePh').hidden = !ph
}
function render() {
  const r = rooms[room], s = styles[style], cur = current()
  ;[...tabs.children].forEach((b, i) => b.setAttribute('aria-selected', String(i === room)))
  ;[...chips.children].forEach((b, i) => b.setAttribute('aria-checked', String(i === style)))
  $('#stageRoom').textContent = r.name; $('#stageStyle').textContent = s.name
  count.textContent = `${style + 1} / ${styles.length}`
  note.textContent = s.note || ''
  imgA.alt = imgB.alt = `${r.name} in the ${s.name} style`
  show(cur?.src, cur?.placeholder)
  // independent layers (overlays generated from the base style): sofa, rug, cabinets, countertops...
  const showAx = !!r.axes?.length && s.id === r.axesBase
  axesEl.hidden = !showAx; axesEl.replaceChildren(); layers.replaceChildren()
  if (showAx) r.axes.forEach((ax) => {
    const h = mk('h3', { textContent: ax.label }), row = mk('div', { className: 'row' }); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', ax.label)
    const img = mk('img', { className: 'off', alt: '', decoding: 'async' }); layers.append(img)
    const pick = (oid) => { sel[`${r.id}.${ax.id}`] = oid; const o = ax.options.find((x) => x.id === oid); if (o) { img.src = o.src; img.classList.remove('off') } else img.classList.add('off'); [...row.children].forEach((b) => b.setAttribute('aria-checked', String(b.dataset.o === String(oid)))) }
    ;[{ id: null, label: 'Default' }, ...ax.options].forEach((o) => { const b = mk('button', { type: 'button', textContent: o.label }); b.dataset.o = o.id; b.setAttribute('role', 'radio'); b.onclick = () => pick(o.id); row.append(b) })
    axesEl.append(h, row); pick(sel[`${r.id}.${ax.id}`] ?? null)
    ax.options.forEach((o) => preload(o.src))
  })
  Object.values(r.images).forEach((i) => preload(i.src))
  rooms[(room + 1) % rooms.length] && Object.values(rooms[(room + 1) % rooms.length].images).forEach((i) => preload(i.src))
}
const step = (d) => { style = (style + d + styles.length) % styles.length; finish = null; render() }
$('#prev').onclick = () => { step(-1); stopCycle() }; $('#next').onclick = () => { step(1); stopCycle() }
stage.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { step(1); stopCycle() } else if (e.key === 'ArrowLeft') { step(-1); stopCycle() } })
let sx = null
stage.addEventListener('pointerdown', (e) => { sx = e.clientX }); stage.addEventListener('pointerup', (e) => { if (sx != null && Math.abs(e.clientX - sx) > 40) { step(e.clientX < sx ? 1 : -1); stopCycle() } sx = null })
const play = $('#play')
function stopCycle() { clearInterval(timer); timer = null; play.setAttribute('aria-pressed', 'false'); play.textContent = 'Cycle styles' }
play.onclick = () => { if (timer) return stopCycle(); play.setAttribute('aria-pressed', 'true'); play.textContent = 'Stop'; timer = setInterval(() => step(1), reduced ? 4500 : 2800) }
render()
