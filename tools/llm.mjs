// Shared OpenCode Go client: streaming Anthropic-compatible messages with the account's access token.
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

const ENDPOINT = 'https://opencode.ai/inference/anthropic/v1/messages'

let tokenCache = null
export function getToken() {
  if (tokenCache) return tokenCache
  const out = execSync('npx --yes @opencode/console token --json', { env: { ...process.env, NODE_USE_ENV_PROXY: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }).toString()
  tokenCache = JSON.parse(out).access_token
  return tokenCache
}

export async function callModel({ model, system, messages, maxTokens = 32000, thinking = 12000 }) {
  const payload = { model, max_tokens: maxTokens, system, messages, stream: true }
  payload.thinking = thinking > 0 ? { type: 'enabled', budget_tokens: thinking } : { type: 'disabled' }
  const body = JSON.stringify(payload)
  let lastErr
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'anthropic-version': '2023-06-01',
          'x-api-key': getToken(),
          'x-opencode-session': randomUUID(),
        },
        body,
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error(`HTTP ${res.status}: ${t.slice(0, 400)}`)
      }
      let text = ''
      let usage = {}
      const decoder = new TextDecoder()
      let buf = ''
      for await (const chunk of res.body) {
        buf += decoder.decode(chunk, { stream: true })
        let idx
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const evt = buf.slice(0, idx)
          buf = buf.slice(idx + 2)
          const dataLine = evt.split('\n').find((l) => l.startsWith('data:'))
          if (!dataLine) continue
          const data = dataLine.slice(5).trim()
          if (!data || data === '[DONE]') continue
          let j
          try { j = JSON.parse(data) } catch { continue }
          if (j.type === 'content_block_delta' && j.delta?.type === 'text_delta') text += j.delta.text
          if (j.type === 'message_delta' && j.usage) usage = { ...usage, ...j.usage }
          if (j.type === 'message_start' && j.message?.usage) usage = { ...usage, ...j.message.usage }
          if (j.type === 'error') throw new Error('stream error: ' + JSON.stringify(j.error).slice(0, 300))
        }
      }
      return { text, usage }
    } catch (e) {
      lastErr = e
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
    }
  }
  throw lastErr
}

