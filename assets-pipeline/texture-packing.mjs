import { writeFile } from 'node:fs/promises'

// Keep this channel order in sync with the runtime reader in materials.ts.
export const channels = ['color', 'normal', 'arm']

export async function writeTexturePack(path, maps) {
  const lengths = Buffer.alloc(channels.length * 4)
  const payload = []
  for (const [index, channel] of channels.entries()) {
    const bytes = maps[channel]
    if (!bytes) continue
    lengths.writeUInt32LE(bytes.length, index * 4)
    payload.push(bytes)
  }
  await writeFile(path, Buffer.concat([lengths, ...payload]))
}

export function textureChannel(pack, channel) {
  const index = channels.indexOf(channel)
  if (index === -1) throw new Error(`Unknown texture channel ${channel}`)
  let offset = channels.length * 4
  for (let i = 0; i < index; i++) offset += pack.readUInt32LE(i * 4)
  const length = pack.readUInt32LE(index * 4)
  if (!length || offset + length > pack.length) throw new Error(`Missing texture channel ${channel}`)
  return pack.subarray(offset, offset + length)
}
