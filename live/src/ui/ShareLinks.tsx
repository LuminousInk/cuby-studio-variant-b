import { useRef, useState } from 'react'
import { hasLaInteriors } from '../model/homes/laRebuildStyles'
import type { HomeSpec } from '../model/spec'
import { encodeQueryState, encodeState } from './state'
import type { AppState } from './state'
import { IconShare } from './icons'

const website = 'https://demonstration.cuby-technologies.com/studio/'

export function artifactPage(addresses = [location.href, document.referrer]): URL | undefined {
  for (const address of addresses) {
    if (!address) continue
    const url = new URL(address)
    if (url.hostname === 'claude.ai' && /^\/artifacts?\//.test(url.pathname)) return url
  }
  if (typeof window !== 'undefined' && (window as Window & { claude?: { use?: unknown } }).claude?.use) return new URL(location.href)
}

export const artifactConfiguration = (homeId: string) => 'cuby.artifact.configuration.' + homeId

export function artifactLink(state: AppState, base: URL, code = encodeState(state)): URL {
  const url = new URL(base)
  url.search = ''
  url.hash = (state.viewOnly ? 'view-' : '') + code
  return url
}

export function websiteLink(state: AppState, base: string, embed = false): URL {
  const url = new URL(base)
  url.hash = ''
  url.search = encodeQueryState(state).toString()
  if (embed) url.searchParams.set('embed', '1')
  return url
}

const escape = (text: string) => text.replace(/["&<>]/g, (char) =>
  ({ '"': '&quot;', '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]!)

export function embedSnippet(url: URL, name: string): string {
  return `<iframe src="${escape(url.href)}" title="${escape(name)} walkthrough" width="100%" height="640" loading="lazy" allow="fullscreen; clipboard-write"></iframe>`
}

export function ShareLinks({ state, home, artifact, onToast }: {
  state: AppState; home: HomeSpec; artifact?: URL; onToast: (message: string) => void
}) {
  const [fallback, setFallback] = useState<{ label: string; value: string }>()
  const output = useRef<HTMLTextAreaElement>(null)
  const base = artifact && !hasLaInteriors(home) ? new URL('app/', website).href : location.href
  const link = (viewOnly?: true) => {
    const shared = { ...state, viewOnly }
    return (artifact ? artifactLink(shared, artifact) : websiteLink(shared, base)).href
  }
  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setFallback(undefined)
      onToast(label + ' copied')
    } catch {
      setFallback({ label, value })
      requestAnimationFrame(() => { output.current?.focus(); output.current?.select() })
    }
  }
  return <>
    <div className="tool-rows share-link-rows">
      <button type="button" onClick={() => void copy('Configuration link', link())}><IconShare size={19} />Copy configuration link</button>
      <button type="button" onClick={() => void copy('Embed snippet', embedSnippet(websiteLink(state, base, true), home.name))}>Copy embed snippet</button>
      <button type="button" onClick={() => void copy('View-only link', link(true))}>Copy view-only link</button>
    </div>
    {fallback && <textarea ref={output} className="share-link-output" rows={3} readOnly aria-label={fallback.label} value={fallback.value}
      onFocus={(event) => event.currentTarget.select()} />}
    <details className="share-embed-help">
      <summary>Embed messages</summary>
      <p>Same-origin hosts send <code>reveal</code>, <code>hide</code>, <code>switch-home</code> with a home ID, or <code>start-new</code> using <code>source: 'cuby-site'</code>.</p>
      <p>The viewer sends <code>progress</code> with <code>phase</code> and <code>pct</code>, <code>ready</code> with the home ID, <code>close</code>, or <code>error</code> with a message using <code>source: 'cuby-studio'</code>.</p>
    </details>
  </>
}
