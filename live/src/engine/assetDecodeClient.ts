import DecodeWorker from './assetDecode.worker?worker&inline'
import { decodeAsset } from './assetDecode'
import type { AssetDecodeJobs, MeshoptInput } from './assetDecode'

let worker: Worker | null | undefined
let nextId = 0
const pending = new Map<number, { done: (result: unknown) => void; fail: () => void }>()

function disableWorker(): void {
  worker?.terminate()
  worker = null
  for (const job of pending.values()) job.fail()
  pending.clear()
}

function hostWorker(): Worker | null {
  if (worker !== undefined) return worker
  try {
    worker = new DecodeWorker()
    worker.onmessage = ({ data }: MessageEvent<{ id: number; result: unknown; failed?: boolean }>) => {
      const job = pending.get(data.id)
      pending.delete(data.id)
      if (data.failed) job?.fail()
      else job?.done(data.result)
    }
    worker.onerror = (event) => { event.preventDefault(); disableWorker() }
    worker.onmessageerror = disableWorker
  } catch {
    worker = null
  }
  return worker
}

async function runOnWorker(kind: keyof AssetDecodeJobs | 'meshopt', input: unknown, transfer: Transferable[] = []): Promise<unknown> {
  const host = typeof Worker === 'undefined' ? null : hostWorker()
  if (host && (kind !== 'atlas' || typeof OffscreenCanvas !== 'undefined')) {
    const id = ++nextId
    try {
      const result = await new Promise<unknown>((done, reject) => {
        pending.set(id, { done, fail: reject })
        // Retain the original source for the fallback. The worker transfers the large decoded arrays back.
        host.postMessage({ id, kind, input }, transfer)
      })
      return result
    } catch {
      pending.delete(id)
    }
  }
}

export async function decodeOnWorker<K extends keyof AssetDecodeJobs>(
  kind: K, input: AssetDecodeJobs[K]['input'],
): Promise<AssetDecodeJobs[K]['result']> {
  const result = await runOnWorker(kind, input)
  if (result !== undefined) return result as AssetDecodeJobs[K]['result']
  return decodeAsset[kind](input)
}

export async function decodeMeshoptOnWorker(count: number, stride: number, source: Uint8Array, mode: string, filter: string) {
  if (typeof Worker !== 'undefined' && hostWorker()) {
    // The loader's view shares the model buffer. Transfer only this view's compressed bytes.
    const compressed = source.slice()
    const input: MeshoptInput = { count, stride, source: compressed, mode, filter }
    const decoded = await runOnWorker('meshopt', input, [compressed.buffer])
    if (decoded !== undefined) return decoded as Uint8Array<ArrayBuffer>
  }
  const { MeshoptDecoder } = await import('./vendor/meshoptReference.js')
  return MeshoptDecoder.decodeGltfBufferAsync(count, stride, source, mode, filter)
}
