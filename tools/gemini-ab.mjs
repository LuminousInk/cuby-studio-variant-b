// NODE_USE_ENV_PROXY=1 node tools/gemini-ab.mjs [--model MODEL] [--jobs N] [--subject room|house] pair.jpg ...
// Each line of stdout is one judgment. Keep the pairing key separate until scoring.
import { readFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { parseArgs } from 'node:util'

const { values, positionals: images } = parseArgs({
  allowPositionals: true,
  options: { model: { type: 'string', default: 'gemini-3-flash-preview' }, jobs: { type: 'string', default: '1' },
    subject: { type: 'string', default: 'room' } },
})
const model = values.model
const jobs = Number(values.jobs)
const types = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp' }
if (!images.length || !Number.isSafeInteger(jobs) || jobs < 1 || !['room', 'house'].includes(values.subject) || images.some((image) => !types[extname(image).toLowerCase()])) {
  console.error('Usage: node tools/gemini-ab.mjs [--model MODEL] [--jobs N] [--subject room|house] pair.jpg ...')
  process.exit(2)
}

const prompt = [
  `The left side A and right side B show the same ${values.subject}. Which side looks more like a photograph of a real ${values.subject}?`,
  values.subject === 'house'
    ? 'Judge photographic plausibility from the visible evidence in both images. Consider light, material detail, glazing, landscaping, shadows and perspective.'
    : 'Judge photographic plausibility from the visible evidence in both images. Consider how light falls across surfaces, how furnishings meet the floor, and how materials and reflections respond.',
  'Choose the stronger side even if the difference is small. In one or two sentences identify the visible differences that decided your vote and where you see them.',
  'Return only a JSON object with "winner" equal to "A" or "B" and a nonempty string "reason".',
].join(' ')

async function judge(image) {
  const mime = types[extname(image).toLowerCase()]
  const content = [
    { type: 'text', text: prompt },
    { type: 'image_url', image_url: { url: `data:image/${mime};base64,${(await readFile(image)).toString('base64')}` } },
  ]
  // The session proxy supplies the credential, as in gemini-qa.mjs.
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer proxy-injected' },
    body: JSON.stringify({ model, messages: [{ role: 'user', content }], max_tokens: 4000 }),
    signal: AbortSignal.timeout(160_000),
  })
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`)
    if (response.status === 429) {
      const body = await response.json().catch(() => null)
      const details = (Array.isArray(body) ? body[0] : body)?.error?.details ?? []
      const quota = details.flatMap(({ violations }) => violations ?? [])[0]
      error.quota = quota?.quotaId
      error.quotaLimit = quota?.quotaValue
      error.retryAfter = response.headers.get('retry-after') ?? details.find(({ retryDelay }) => retryDelay)?.retryDelay
    }
    throw error
  }
  const result = await response.json()
  const answer = result.choices?.[0]?.message?.content?.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi, '')
  let vote
  try { vote = JSON.parse(answer) } catch { throw new Error('The judge did not return valid JSON') }
  if (!['A', 'B'].includes(vote?.winner) || typeof vote.reason !== 'string' || !vote.reason.trim()) {
    throw new Error('The judge did not return a winner and reason')
  }
  return { winner: vote.winner, reason: vote.reason.trim() }
}

let next = 0
async function batch() {
  while (next < images.length) {
    const image = images[next++]
    const id = basename(image, extname(image))
    try {
      const vote = await judge(image)
      console.log(JSON.stringify({ id, model, ...vote }))
    } catch (error) {
      const message = error.cause?.code ? `${error.message} (${error.cause.code})` : error.message
      console.log(JSON.stringify({ id, model, error: message, quota: error.quota, quotaLimit: error.quotaLimit, retryAfter: error.retryAfter }))
      process.exitCode = 1
    }
  }
}

await Promise.all(Array.from({ length: Math.min(jobs, images.length) }, batch))
