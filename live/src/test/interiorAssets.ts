import './domStub'
import { readFile } from 'node:fs/promises'

type Document = Record<string, unknown> & {
  materials?: Record<string, unknown>[]
  extras?: { cubyLods?: Record<string, Document> }
}

function geometryOnly(document: Document): void {
  delete document.images
  delete document.textures
  for (const material of document.materials ?? []) {
    const extensions = Object.values(material.extensions ?? {})
    for (const entry of [material, material.pbrMetallicRoughness, ...extensions]) {
      if (!entry || typeof entry !== 'object') continue
      const properties = entry as Record<string, unknown>
      for (const key of Object.keys(properties)) if (key.endsWith('Texture')) delete properties[key]
    }
  }
  for (const lod of Object.values(document.extras?.cubyLods ?? {})) geometryOnly(lod)
}

/** Feed the normal glTF decoder the local document, retaining packed geometry and all LODs. */
export async function withInteriorAssets<T>(run: () => Promise<T>): Promise<T> {
  const previous = globalThis.fetch
  globalThis.fetch = async (input) => {
    const path = /^\.\/assets\/models\/([\w-]+\.json)$/.exec(String(input))?.[1]
    if (!path) throw new Error(`Unexpected asset request during interior QA: ${input}`)
    const bytes = await readFile(new URL('../../public/assets/models/' + path, import.meta.url), 'utf8')
    const document = JSON.parse(bytes) as Document
    geometryOnly(document)
    return Response.json(document)
  }
  try { return await run() } finally { globalThis.fetch = previous }
}
