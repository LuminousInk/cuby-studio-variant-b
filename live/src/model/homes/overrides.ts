import type { HomeSpec } from '../spec'

// Edited homes saved on this device (localStorage), keyed by home id.
const KEY = 'cuby-live:spec:'

function safe<T>(fn: () => T, fallback: T): T { try { return fn() } catch { return fallback } }

export function getOverride(id: string): HomeSpec | null {
  return safe(() => { const t = localStorage.getItem(KEY + id); return t ? (JSON.parse(t) as HomeSpec) : null }, null)
}

export function setOverride(spec: HomeSpec): void {
  safe(() => localStorage.setItem(KEY + spec.id, JSON.stringify(spec)), undefined)
}

export function clearOverride(id: string): void {
  safe(() => localStorage.removeItem(KEY + id), undefined)
}
