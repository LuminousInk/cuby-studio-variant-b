import { decodeAsset } from './assetDecode'
import type { AssetDecodeJobs } from './assetDecode'

type Job = { [K in keyof AssetDecodeJobs]: { id: number; kind: K; input: AssetDecodeJobs[K]['input'] } }[keyof AssetDecodeJobs]
const thread = self as unknown as { postMessage: (message: object, transfer?: Transferable[]) => void }

self.onmessage = async ({ data }: MessageEvent<Job>) => {
  const { id } = data
  try {
    if (data.kind === 'atlas') {
      const result = await decodeAsset.atlas(data.input)
      thread.postMessage({ id, result }, [result.data.buffer])
    } else if (data.kind === 'inflate') {
      const result = await decodeAsset.inflate(data.input)
      thread.postMessage({ id, result }, [result.buffer])
    } else {
      const result = await decodeAsset.pack(data.input)
      thread.postMessage({ id, result })
    }
  } catch {
    thread.postMessage({ id, failed: true })
  }
}
