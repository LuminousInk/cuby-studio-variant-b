#!/usr/bin/env node
// Generates higgs/manifest.json: every Higgsfield asset for the Aspen static studio, with fully-resolved prompts,
// reference images, dependencies, priority tiers and output paths. Deterministic. Existing statuses/job ids are preserved.
//   node higgs/scripts/build-manifest.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const styles = JSON.parse(readFileSync(join(ROOT, 'styles.json'), 'utf8'))
const OUT = join(ROOT, 'manifest.json')
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { assets: [] }
const prevById = new Map(prev.assets.map((a) => [a.id, a]))

const NO = 'No people, no text, no logos, no watermarks. Natural colors, real textures, real-world proportions and scale.'
const KEEP = 'Match the attached reference image exactly for the architecture: room shape, window and door positions, ceiling height, openings, and camera framing.'
const KEEP_EXT = 'Match the attached reference image exactly for the architecture: building massing, roof lines, window and door positions, slope of the lot and camera framing.'
const SAME = 'Same place, same camera, same framing and lens as the reference image.'

const assets = []
const add = (a) => {
  const old = prevById.get(a.id)
  assets.push({ status: 'pending', job_id: null, url: null, cost_credits: null, model: null, notes: '', ...a,
    ...(old ? { status: old.status, job_id: old.job_id, url: old.url, cost_credits: old.cost_credits, model: old.model, notes: old.notes } : {}) })
}

// ---------- exterior construction timeline ----------
const EXT_CAMERA = 'Photoreal 16:9 photograph, 28mm lens, camera at eye level (1.6 m) on the garden path looking up at the house from the lower slope, three-quarter view.'
const extGuide = 'higgs/guides/aspen/ext-final.jpg'
styles.exteriorStages.forEach((s, i) => {
  const first = i === 0
  add({
    id: `ext-${s.id}`, kind: 'image', tier: 1, prio: 10 + i, group: 'exterior', title: s.title, aspect: '16:9',
    deps: first ? [] : ['ext-s5'],
    refs: first ? [{ type: 'guide', path: extGuide }] : [{ type: 'guide', path: extGuide }, { type: 'asset', id: 'ext-s5' }],
    prompt: s.id === 's5'
      ? `${EXT_CAMERA} ${s.prompt} ${KEEP_EXT} ${NO}`
      : `${SAME} Now it's the ${s.id === 's1' ? 'STAKE-OUT' : s.id.toUpperCase()} stage of construction: ${s.prompt} Nothing else changes: same slope, same trees, same sky position, same camera. ${NO}`,
    out: `higgs/assets/images/ext-${s.id}.webp`,
  })
})
// s5 must be generated first (anchor), then s1..s4 reference it
const s5 = assets.find((a) => a.id === 'ext-s5'); s5.deps = []; s5.refs = [{ type: 'guide', path: extGuide }]; s5.prio = 9
for (const a of assets) if (a.id !== 'ext-s5' && a.group === 'exterior') a.deps = ['ext-s5']

const moves = [
  'Slow steady dolly-in toward the lot.', 'Slow steady dolly-in and slight crane up.',
  'Slow steady dolly-in, rising gently.', 'Slow steady dolly-in, rising gently.',
]
for (let i = 0; i < 4; i++) {
  const a = styles.exteriorStages[i], b = styles.exteriorStages[i + 1]
  add({
    id: `vid-ext-${i + 1}`, kind: 'video', tier: 1, prio: 30 + i, group: 'exterior', aspect: '16:9', duration_s: 5,
    title: `${a.title} to ${b.title}`, deps: [`ext-${a.id}`, `ext-${b.id}`],
    start: `ext-${a.id}`, end: `ext-${b.id}`, refs: [{ type: 'asset', id: `ext-${a.id}` }, { type: 'asset', id: `ext-${b.id}` }],
    prompt: `Use the reference images as the start frame and the end frame. ${moves[i]} The construction progresses from the first stage to the second, ` +
      `building up in clean, logical order from the ground up. The camera keeps moving in one direction the whole time. No cuts, no shaking, no zooming in and out. ` +
      `Real-world physics: nothing floats or morphs; the house keeps the same footprint, window count and positions. No people's faces close up. No text.`,
    out: `higgs/assets/videos/vid-ext-${i + 1}.mp4`,
  })
}

// ---------- interior stills: 6 stations x 3 styles ----------
styles.stations.forEach((st, si) => {
  styles.styles.forEach((sty, yi) => {
    const id = `int-${st.id}-${sty.id}`
    const anchor = yi === 0
    const anchorId = `int-${st.id}-${styles.styles[0].id}`
    const guide = `higgs/guides/aspen/${st.id}-${sty.id}.jpg`
    const furniture = sty.rooms[st.id]
    const prompt = anchor
      ? `Photoreal interior photograph, 16:9, ${st.camera}. ${KEEP} Style: ${sty.name}. ${sty.materials}. Furnished with ${furniture}. ` +
        `View: ${st.view}. Lighting: ${sty.light}. Architectural-magazine quality, sharp, balanced exposure. ${NO}`
      : `${SAME} Change ONLY the furniture, finishes and styling to the ${sty.name} look: ${sty.materials}. Furnished with ${furniture}. ` +
        `Lighting: ${sty.light}. Everything else stays identical: walls' positions, windows, openings, ceiling, floor plan and the view outside. ${NO}`
    add({
      id, kind: 'image', tier: 1, prio: 100 + si * 10 + yi, group: `room:${st.id}`, style: sty.id, station: st.id, aspect: '16:9',
      title: `${st.name} — ${sty.name}`,
      deps: anchor ? [] : [anchorId],
      refs: anchor ? [{ type: 'guide', path: guide }] : [{ type: 'guide', path: guide }, { type: 'asset', id: anchorId }],
      prompt, out: `higgs/assets/images/${id}.webp`,
    })
  })
})

// ---------- tier 2: independent layers (one axis at a time), composited client-side as alpha overlays ----------
// Each option = "same room, change ONLY <target>" from the default-style anchor. higgs.mjs record -> layers.py turns the raw still into an
// RGBA overlay (diff against the anchor, limited to the object mask when one exists), so any combination of axes works without a combinatorial grid.
const baseStyle = styles.styles[0].id
let lp = 200
for (const ax of styles.axes) {
  for (const o of ax.options) {
    const id = `lay-${ax.room}-${ax.id}-${o.id}`, anchor = `int-${ax.room}-${baseStyle}`
    add({
      id, kind: 'image', tier: 2, prio: lp++, group: `layer:${ax.room}`, style: baseStyle, station: ax.room, axis: ax.id, option: o.id, label: o.label, aspect: '16:9',
      title: `${ax.room} / ${ax.label}: ${o.label}`, deps: [anchor], refs: [{ type: 'asset', id: anchor }],
      prompt: `${SAME} Change ONLY ${ax.target} to ${o.change}. Every other object, surface, shadow, window, light and the whole camera view stay pixel-identical. ${NO}`,
      out: `higgs/assets/images/${id}.webp`, layer_out: `higgs/assets/layers/${id}.webp`,
    })
  }
}

// ---------- tier 3: interior flythrough clips (optional) ----------
add({
  id: 'vid-int-1', kind: 'video', tier: 3, prio: 300, group: 'interior-flythrough', aspect: '16:9', duration_s: 5,
  title: 'Great room push-in toward the deck', deps: ['int-great-mountain-modern'], start: 'int-great-mountain-modern', end: null,
  refs: [{ type: 'asset', id: 'int-great-mountain-modern' }],
  prompt: `Use the reference image as the start frame. A slow, steady dolly forward through the great room toward the tall glazing and the deck beyond. ` +
    `Smooth gimbal motion at eye level, one direction, no cuts, no shaking. Real-world physics: furniture stays still, nothing morphs. No people. No text.`,
  out: 'higgs/assets/videos/vid-int-1.mp4',
})
add({
  id: 'vid-int-2', kind: 'video', tier: 3, prio: 301, group: 'interior-flythrough', aspect: '16:9', duration_s: 5,
  title: 'Kitchen slow orbit', deps: ['int-kitchen-mountain-modern'], start: 'int-kitchen-mountain-modern', end: null,
  refs: [{ type: 'asset', id: 'int-kitchen-mountain-modern' }],
  prompt: `Use the reference image as the start frame. A slow, steady lateral glide along the kitchen island revealing the cabinetry and pendants. ` +
    `Smooth gimbal motion, one direction, no cuts, no shaking. Real-world physics: nothing morphs or floats. No people. No text.`,
  out: 'higgs/assets/videos/vid-int-2.mp4',
})

assets.sort((a, b) => a.tier - b.tier || a.prio - b.prio)
const manifest = {
  version: 1,
  home: 'aspen',
  note: 'Generic public Aspen demo home only. Never add LA Rebuild or any client/parcel data. Prices are filled in at run time from the Higgsfield estimate tools.',
  aspect: '16:9',
  assets,
}
writeFileSync(OUT, JSON.stringify(manifest, null, 2) + '\n')
console.log(`manifest: ${assets.length} assets (${assets.filter((a) => a.kind === 'image').length} images, ${assets.filter((a) => a.kind === 'video').length} videos)`)
for (const t of [1, 2, 3]) console.log(`  tier ${t}: ${assets.filter((a) => a.tier === t).length}`)
