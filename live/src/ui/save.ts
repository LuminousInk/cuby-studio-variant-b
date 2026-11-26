// Saving files works through the claude.ai `downloads` capability inside an artifact viewer
// (plain <a download> links are inert there); elsewhere (local dev, own hosting) a normal link works.
type DownloadsNS = { save: (r: { filename: string; data: Blob | string | ArrayBuffer }) => Promise<{ status: string }> }
type ClaudeWin = Window & { claude?: { use?: (n: string) => Promise<unknown> } }

let nsPromise: Promise<DownloadsNS | null> | null = null
function downloadsNs(): Promise<DownloadsNS | null> {
  if (!nsPromise) {
    const c = (window as ClaudeWin).claude
    nsPromise = c?.use ? (c.use('downloads') as Promise<DownloadsNS | null>).catch(() => null) : Promise.resolve(null)
  }
  return nsPromise
}

export const framed = (() => { try { return window.top !== window.self } catch { return true } })()

/** returns a short human message describing the outcome */
export async function saveFile(filename: string, data: Blob | string): Promise<string> {
  const ns = await downloadsNs()
  if (ns) {
    try {
      const r = await ns.save({ filename, data })
      return r.status === 'saved' ? `Saved ${filename}` : 'Sent'
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'declined') return 'Save cancelled'
      if (code === 'rate_limited') return 'A save is already waiting for you — confirm it first'
      if (code === 'host_unavailable') return 'This app cannot save files — open the page in a browser to save'
      return 'Saving is not available in this view'
    }
  }
  if (framed) return 'Saving is not available in this view'
  const a = document.createElement('a')
  a.href = URL.createObjectURL(typeof data === 'string' ? new Blob([data]) : data)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  return `Saved ${filename}`
}
