import type { HomeSpec } from '../spec'

// Edited homes saved on this device (localStorage), keyed by home id.
const KEY = 'cuby-live:spec:'
export const CUSTOM_HOME_PREFIX = 'my-home-'
export const isCustomHome = (id: string) => id.startsWith(CUSTOM_HOME_PREFIX)


function safe<T>(fn: () => T, fallback: T): T { try { return fn() } catch { return fallback } }

export function getOverride(id: string): HomeSpec | null {
  return safe(() => { const t = localStorage.getItem(KEY + id); return t ? (JSON.parse(t) as HomeSpec) : null }, null)
}

export function setOverride(spec: HomeSpec): boolean {
  return safe(() => {
    localStorage.setItem(KEY + spec.id, JSON.stringify(spec))
    return true
  }, false)
}

export function getCustomHomes(): HomeSpec[] {
  return safe(() => {
    const homes: HomeSpec[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(KEY + CUSTOM_HOME_PREFIX)) continue
      const id = key.slice(KEY.length)
      const home = getOverride(id)
      if (home?.id === id && home.levels?.length && home.views?.length) homes.push(home)
    }
    return homes.reverse()
  }, [])
}

export function clearOverride(id: string): void {
  safe(() => localStorage.removeItem(KEY + id), undefined)
}
