import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

// Run against a public build made with the generated private asset present.
const [dist, addressFile] = process.argv.slice(2)
const asset = fileURLToPath(new URL('../../live/private-assets/parcel/site.bin', import.meta.url))
const secret = readFileSync(asset)
if (!dist || !addressFile) throw new Error('Expected the public build path and external address-file path')

test('public output excludes private terrain, coordinates and address', () => {
  assert.equal(secret.subarray(0, 4).toString(), 'LAP1')
  const end = 12 + secret.readUInt32LE(4)
  const farOffset = end + secret.readUInt32LE(8)
  const { location, geocode, farBytes } = JSON.parse(secret.subarray(12, end))
  const address = readFileSync(addressFile, 'utf8').trim().replace(/\s+/g, ' ').toLowerCase()
  assert.ok(address.length > 8)
  const addressLine = address.split(',')[0]
  const coordinateStrings = [location.latitude, location.longitude, geocode.x, geocode.y].flatMap((value) =>
    [String(value), value.toFixed(5), value.toFixed(6), value.toFixed(7)])
  const privateStrings = [...new Set([
    address, encodeURIComponent(address), addressLine, encodeURIComponent(addressLine),
    addressLine.replaceAll(' ', '+'), ...coordinateStrings,
  ])]
  const signatures = [secret.subarray(end, end + 64), secret.subarray(farOffset, farOffset + 64)]
  if (farBytes) signatures.push(secret.subarray(farOffset + farBytes, farOffset + farBytes + 64))
  const privatePath = /private[-_]?parcel|private-assets|la-rebuild-parcel|(?:^|\/)la-rebuild(?:[-./]|$)/i
  let files = 0
  for (const file of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue
    files++
    const relative = join(file.parentPath, file.name).slice(dist.length)
    assert.ok(!privatePath.test(relative), 'A private asset path is present in the public output')
    const data = readFileSync(join(file.parentPath, file.name))
    assert.ok(!signatures.some((signature) => data.includes(signature)), 'A private raster is present in the public output')
    if (/\.(?:css|html|js|json|map|md|svg|txt|xml)$/i.test(file.name)) {
      const source = data.toString().toLowerCase()
      assert.ok(!source.includes('la-rebuild-parcel.bin'), 'Public code references the private terrain asset')
      assert.ok(!privateStrings.some((token) => source.includes(token)), 'A private address or coordinate is present in public text')
    }
  }
  assert.ok(files > 100, 'Expected a complete public artifact')
})
