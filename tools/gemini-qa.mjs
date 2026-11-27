// Art-director visual QA by Gemini (vision), single-shot, no tools.
//   NODE_USE_ENV_PROXY=1 node tools/gemini-qa.mjs <img.png> [more.png ...] "what to check"
// The API key is injected by the session's network proxy (Authorization: Bearer); nothing is read from disk or env.
import { readFileSync } from 'node:fs'
const args = process.argv.slice(2)
const imgs = args.filter((a) => /\.(png|jpe?g|webp)$/i.test(a))
const ask = args.filter((a) => !imgs.includes(a)).join(' ') || 'General visual quality.'
const content = [{ type: 'text', text: `You are a demanding art director for photoreal architectural visualization (think Shapespark, Lumion, high-end real-estate renders of Pacific Palisades homes). Critique these screenshots of a real-time WebGL home configurator running on a phone. Focus: ${ask}\nList the 3-8 most important concrete visual problems (what, where in the image, why it looks fake or broken) and a specific fix for each, most important first. Then give a 1-10 realism score. Be terse.` }]
for (const f of imgs) content.push({ type: 'image_url', image_url: { url: `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}` } })
for (const model of ['gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.1-flash-lite']) {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer proxy-injected' },
    body: JSON.stringify({ model, messages: [{ role: 'user', content }], max_tokens: 4000 }),
  })
  const t = await r.text()
  if (!r.ok) { console.error(`[${model}] ${r.status} ${t.slice(0, 200)}`); continue }
  const j = JSON.parse(t)
  console.log(`[${model}]\n` + (j.choices?.[0]?.message?.content ?? t))
  process.exit(0)
}
process.exit(1)
