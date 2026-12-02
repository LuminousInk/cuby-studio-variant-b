#!/usr/bin/env node
// Assemble higgs/dist: the static site + assets.json + media (real Higgsfield output where present, placeholders otherwise).
//   node higgs/scripts/build-site.mjs        (run `python3 higgs/scripts/placeholders.py` once first)
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, cpSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HIGGS = join(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = resolve(HIGGS, '..')
const DIST = join(HIGGS, 'dist')
const manifest = JSON.parse(readFileSync(join(HIGGS, 'manifest.json'), 'utf8'))
const styles = JSON.parse(readFileSync(join(HIGGS, 'styles.json'), 'utf8'))
rmSync(DIST, { recursive: true, force: true }); mkdirSync(join(DIST, 'media'), { recursive: true })
cpSync(join(HIGGS, 'site'), DIST, { recursive: true })
const fonts = join(REPO, 'site/demo/public/fonts')
if (existsSync(fonts)) { mkdirSync(join(DIST, 'fonts'), { recursive: true }); for (const f of readdirSync(fonts)) if (f.endsWith('.woff2')) cpSync(join(fonts, f), join(DIST, 'fonts', f)) }

const copy = (id) => {
  const a = manifest.assets.find((x) => x.id === id)
  const real = a && a.status === 'done' && existsSync(join(REPO, a.out))
  const src = real ? join(REPO, a.out) : join(HIGGS, 'assets/placeholders', `${id}.webp`)
  if (!existsSync(src)) return null
  cpSync(src, join(DIST, 'media', `${id}.webp`))
  return { src: `media/${id}.webp`, placeholder: !real }
}
const notes = {
  'mountain-modern': 'Knotty pine, reclaimed oak, hammered copper and deep green, warmed with wool and aged brass.',
  'california-modern': 'Honeyed oak, honed limestone and natural linen, with olive and terracotta accents.',
  'modern-farmhouse': 'Warm-white shiplap, white oak and soapstone, with sage and clay accents in blackened iron and brass.',
}
const rooms = styles.stations.map((st) => {
  const images = {}
  for (const sty of styles.styles) { const r = copy(`int-${st.id}-${sty.id}`); if (r) images[sty.id] = r }
  const finishes = manifest.assets.filter((a) => a.group === `finish:${st.id}`).map((a) => ({ id: a.id.split('-').pop(), label: a.id.split('-').pop().replace(/^./, (c) => c.toUpperCase()), ...copy(a.id) })).filter((f) => f.src)
  return { id: st.id, name: st.name, images, finishes, finishBase: finishes.length ? 'mountain-modern' : null }
})
const hf = join(HIGGS, 'assets/frames.json')
if (!existsSync(hf)) { console.error('no hero frames: run `python3 higgs/scripts/placeholders.py` or `higgs.mjs frames`'); process.exit(1) }
const frames = JSON.parse(readFileSync(hf, 'utf8'))
for (const k of ['desktop', 'mobile']) cpSync(join(HIGGS, 'assets/frames', k), join(DIST, frames[k].dir), { recursive: true })
const out = {
  placeholder: frames.placeholder || rooms.some((r) => Object.values(r.images).some((i) => i.placeholder)),
  styles: styles.styles.map((s) => ({ id: s.id, name: s.name, tagline: s.tagline, note: notes[s.id] ?? '' })),
  stages: frames.stages, hero: { desktop: frames.desktop, mobile: frames.mobile }, rooms,
}
writeFileSync(join(DIST, 'assets.json'), JSON.stringify(out, null, 2))
console.log(`dist ready: ${rooms.length} rooms, ${frames.desktop.count} desktop frames${out.placeholder ? ' (contains placeholders)' : ''}`)
