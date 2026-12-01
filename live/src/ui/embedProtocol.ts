import type { OpeningProgress } from '../engine/sceneWork'

export function readStudioParams(search: string) {
  const params = new URLSearchParams(search)
  const preload = params.get('preload') === '1'
  return {
    home: params.get('home'),
    view: params.get('view'),
    startNew: params.get('start') === 'new',
    embed: preload || params.get('embed') === '1',
    preload,
  }
}

type SiteMessage = { type: 'reveal' | 'hide' | 'start-new' } | { type: 'switch-home'; home: string }
type StudioMessage =
  | { type: 'progress'; phase: Parameters<OpeningProgress>[0]; pct: number }
  | { type: 'ready'; home: string }
  | { type: 'close' }
  | { type: 'error'; message: string }

export function readSiteMessage(
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  origin: string,
  parent: Window,
): SiteMessage | null {
  if (event.origin !== origin || event.source !== parent) return null
  const data = event.data
  if (!data || typeof data !== 'object' || data.source !== 'cuby-site') return null
  switch (data.type) {
    case 'reveal':
    case 'hide':
    case 'start-new':
      return { type: data.type }
    case 'switch-home':
      return typeof data.home === 'string' && data.home.trim() ? { type: data.type, home: data.home } : null
    default:
      return null
  }
}

export function postStudioMessage(message: StudioMessage): void {
  if (window.parent !== window) window.parent.postMessage({ source: 'cuby-studio', ...message }, location.origin)
}

