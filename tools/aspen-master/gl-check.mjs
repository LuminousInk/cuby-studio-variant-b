// Confirms WebGL2 and reports the GPU Chromium is really using, for --gpu (native ANGLE) or the default SwiftShader path.
// Usage: node tools/aspen-master/gl-check.mjs [--gpu]
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const here = dirname(fileURLToPath(import.meta.url))
const requireLive = createRequire(join(resolve(here, '../../live'), 'package.json'))
const { values } = parseArgs({ options: { gpu: { type: 'boolean' } } })
const { chromium } = requireLive(requireLive.resolve('playwright'))
const args = values.gpu
  ? ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist']
  : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox']
const browser = await chromium.launch({ headless: true, args })
try {
  const page = await browser.newPage()
  const info = await page.evaluate(() => {
    const c = document.createElement('canvas')
    const gl2 = c.getContext('webgl2')
    if (!gl2) return { webgl2: false }
    const dbg = gl2.getExtension('WEBGL_debug_renderer_info')
    return {
      webgl2: true,
      vendor: dbg ? gl2.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl2.getParameter(gl2.VENDOR),
      renderer: dbg ? gl2.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl2.getParameter(gl2.RENDERER),
      version: gl2.getParameter(gl2.VERSION),
      maxTexture: gl2.getParameter(gl2.MAX_TEXTURE_SIZE),
    }
  })
  console.log(JSON.stringify({ mode: values.gpu ? 'gpu' : 'swiftshader', browser: browser.version(), ...info }, null, 2))
  const software = /swiftshader|llvmpipe|software/i.test(info.renderer ?? '')
  if (!info.webgl2 || (values.gpu && software)) process.exitCode = 1
} finally {
  await browser.close()
}
