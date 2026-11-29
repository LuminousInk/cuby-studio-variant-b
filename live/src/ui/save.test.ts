import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('file exports', () => {
  it('requests a browser download when framed without the host capability', async () => {
    const anchor = { href: '', download: '', click: vi.fn() }
    const frame = { top: {}, self: {} }
    vi.stubGlobal('window', frame)
    vi.stubGlobal('document', { createElement: vi.fn(() => anchor) })
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const { saveFile } = await import('./save')
    const blob = new Blob(['content'])

    expect(await saveFile('home.sh3d', blob)).toBe('Download requested for home.sh3d')
    expect(createUrl).toHaveBeenCalledWith(blob)
    expect(anchor).toMatchObject({ href: 'blob:test', download: 'home.sh3d' })
    expect(anchor.click).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(5000)
    expect(revokeUrl).toHaveBeenCalledWith('blob:test')
  })

  it('gives the host download capability precedence', async () => {
    const save = vi.fn(async () => ({ status: 'saved' }))
    const use = vi.fn(async () => ({ save }))
    vi.stubGlobal('window', { top: {}, self: {}, claude: { use } })
    const createUrl = vi.spyOn(URL, 'createObjectURL')
    const { saveFile } = await import('./save')

    expect(await saveFile('home.pdf', 'content')).toBe('Saved home.pdf')
    expect(use).toHaveBeenCalledWith('downloads')
    expect(save).toHaveBeenCalledWith({ filename: 'home.pdf', data: 'content' })
    expect(createUrl).not.toHaveBeenCalled()
  })
})
