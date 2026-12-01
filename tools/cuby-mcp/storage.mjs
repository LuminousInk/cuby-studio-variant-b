import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { link, lstat, mkdir, open, readdir, realpath, rename, unlink, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { ROOT } from './studio.mjs'

const userDir = join(ROOT, 'homes-user')
export const slugPattern = '^[a-z0-9][a-z0-9-]{0,63}$'
const slug = new RegExp(slugPattern)
const sizeLimit = 4 * 1024 * 1024

async function directory() {
  await mkdir(userDir, { recursive: true, mode: 0o700 })
  if (await realpath(userDir) !== userDir) throw new Error('homes-user must be a real directory inside the repository.')
  return userDir
}

async function homePath(id) {
  if (!slug.test(id)) throw new Error('Use a home ID with lowercase letters, digits and hyphens.')
  return join(await directory(), id + '.json')
}

export async function userHomes() {
  return (await readdir(await directory(), { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && slug.test(entry.name.slice(0, -5)))
    .map((entry) => entry.name.slice(0, -5)).sort()
}

export async function readHome(id) {
  const path = await homePath(id)
  const file = await (async () => {
    if (!(await lstat(path)).isFile()) throw new Error('Not a regular file')
    return open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  })().catch((error) => {
    if (error.code === 'ENOENT') throw new Error(`Home “${id}” does not exist. Use list_homes or create_home.`)
    throw new Error(`Cannot open ${id}.json as a regular local home file.`)
  })
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > sizeLimit) throw new Error('The home file must be a regular JSON file under 4 MB.')
    const text = await file.readFile({ encoding: 'utf8' })
    if (Buffer.byteLength(text) > sizeLimit) throw new Error('The home file exceeds 4 MB.')
    return { path, home: JSON.parse(text) }
  } finally {
    await file.close()
  }
}

export async function writeHome(id, home, create = false) {
  const target = await homePath(id)
  const staged = join(userDir, `.${id}.${randomUUID()}.tmp`)
  const text = JSON.stringify(home, null, 2) + '\n'
  if (Buffer.byteLength(text) > sizeLimit) throw new Error('This home exceeds the 4 MB local file limit.')
  await writeFile(staged, text, { flag: 'wx', mode: 0o600 })
  try {
    if (create) {
      await link(staged, target).catch((error) => {
        if (error.code === 'EEXIST') throw new Error(`Home “${id}” already exists. Pick another ID.`)
        throw error
      })
    } else await rename(staged, target)
  } finally {
    await unlink(staged).catch(() => {})
  }
  return target
}

export async function withHomeLock(id, fn) {
  const target = await homePath(id)
  const path = target + '.lock'
  const file = await open(path, 'wx', 0o600).catch((error) => {
    if (error.code === 'EEXIST') throw new Error(`Home “${id}” is being edited. Retry after the other edit finishes.`)
    throw error
  })
  try {
    return await fn()
  } finally {
    await file.close()
    await unlink(path)
  }
}

export async function outputPath(id, extension) {
  return join(await directory(), `${id}-${randomUUID().slice(0, 8)}.${extension}`)
}

export const inRepo = (path) => path === ROOT || path.startsWith(ROOT + sep)
export const displayPath = (path) => relative(ROOT, path)

export async function localFile(path) {
  try {
    const resolved = await realpath(path)
    if (!inRepo(resolved) || !(await lstat(resolved)).isFile()) return null
    return resolved
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}
