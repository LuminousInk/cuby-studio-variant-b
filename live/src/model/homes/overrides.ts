import type { HomeSpec } from '../spec'

// Edited homes saved on this device, keyed by home id.
const KEY = 'cuby-live:spec:'
const STORE = 'homes'
const meshHomes = new Map<string, HomeSpec>()
let database: Promise<IDBDatabase | null> | undefined
export const CUSTOM_HOME_PREFIX = 'my-home-'
export const isCustomHome = (id: string) => id.startsWith(CUSTOM_HOME_PREFIX)


function safe<T>(fn: () => T, fallback: T): T { try { return fn() } catch { return fallback } }

export function getOverride(id: string): HomeSpec | null {
  return meshHomes.get(id) ?? safe(() => { const t = localStorage.getItem(KEY + id); return t ? (JSON.parse(t) as HomeSpec) : null }, null)
}

export function getHomeOverride(base: HomeSpec): HomeSpec | null {
  const saved = getOverride(base.id)
  return isCustomHome(base.id) || saved?.planRevision === base.planRevision ? saved : null
}

function openDatabase(): Promise<IDBDatabase | null> {
  return database ??= new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return }
    const request = indexedDB.open('cuby-live:imported-homes', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = request.onblocked = () => resolve(null)
  }).catch(() => null)
}

export async function restoreMeshHomes(): Promise<void> {
  const db = await openDatabase()
  if (!db) return
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE).objectStore(STORE).getAll()
    request.onsuccess = () => {
      for (const home of request.result as HomeSpec[]) meshHomes.set(home.id, home)
      resolve()
    }
    request.onerror = () => resolve()
  }).catch(() => {})
}

async function writeMeshHome(write: (store: IDBObjectStore) => void): Promise<boolean> {
  const db = await openDatabase()
  if (!db) return false
  return new Promise<boolean>((resolve) => {
    const transaction = db.transaction(STORE, 'readwrite')
    transaction.oncomplete = () => resolve(true)
    transaction.onabort = () => resolve(false)
    write(transaction.objectStore(STORE))
  }).catch(() => false)
}

export async function setOverride(spec: HomeSpec): Promise<boolean> {
  // Embedded meshes and photos can exceed the Web Storage quota.
  if (meshHomes.has(spec.id) || spec.furniture?.some((item) => item.imported?.mesh) ||
      spec.hotspots?.some(({ image }) => image?.startsWith('data:'))) {
    const saved = await writeMeshHome((store) => store.put(spec))
    if (saved) {
      meshHomes.set(spec.id, spec)
      safe(() => localStorage.removeItem(KEY + spec.id), undefined)
      return true
    }
    if (meshHomes.has(spec.id)) return false
  }
  return safe(() => {
    localStorage.setItem(KEY + spec.id, JSON.stringify(spec))
    return true
  }, false)
}

export function getCustomHomes(): HomeSpec[] {
  const local = safe(() => {
    const homes: HomeSpec[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(KEY + CUSTOM_HOME_PREFIX)) continue
      const id = key.slice(KEY.length)
      if (meshHomes.has(id)) continue
      const home = getOverride(id)
      if (home?.id === id && home.levels?.length && home.views?.length) homes.push(home)
    }
    return homes.reverse()
  }, [])
  return [...Array.from(meshHomes.values()).filter((home) => isCustomHome(home.id)).reverse(), ...local]
}

export async function clearOverride(id: string): Promise<boolean> {
  if (meshHomes.has(id)) {
    const cleared = await writeMeshHome((store) => store.delete(id))
    if (!cleared) return false
    meshHomes.delete(id)
  }
  return safe(() => { localStorage.removeItem(KEY + id); return true }, false)
}
