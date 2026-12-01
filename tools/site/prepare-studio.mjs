// Wire the still catalog and Vite entry chunks into the assembled static page.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { heroShot, imageSources, lightName } from '../../site/demo/public/studio/studio-media.js'

const studio = process.argv[2]
if (!studio) throw new Error('Usage: node tools/site/prepare-studio.mjs <assembled studio directory>')

const page = join(studio, 'index.html')
const app = readFileSync(join(studio, 'app/index.html'), 'utf8')
const chunks = [...app.matchAll(/(?:src|href)="\.\/(assets\/[a-z0-9_.-]+\.js)"/gi)].map(match => 'app/' + match[1])
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const attr = (tag, name, value) => tag.replace(new RegExp(`\\b${name}="[^"]*"`), () => `${name}="${escape(value)}"`)

let html = readFileSync(page, 'utf8')
const head = [`  <meta name="cuby-app-chunks" content="${chunks.join(' ')}">`]
const manifestPath = join(studio, 'img/manifest.json')
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  head.push('  <link rel="alternate" type="application/json" href="img/manifest.json" data-render-manifest>')
  const home = (manifest.homes ?? []).find(candidate => candidate.id === 'woodland-modern')
  const hero = heroShot(home?.shots)
  if (hero) {
    const { src, srcset } = imageSources(hero.files, 1200)
    html = html
      .replace(/<link[^>]*id="hero-preload"[^>]*>/, tag => attr(attr(tag, 'href', src), 'imagesrcset', srcset))
      .replace(/<img[^>]*id="hero-image"[^>]*>/, tag => attr(attr(tag, 'src', src), 'srcset', srcset))
      .replace(/<meta property="og:image"[^>]*>/, tag => attr(tag, 'content', `https://demonstration.cuby-technologies.com/studio/${imageSources(hero.files, 2400).src}`))
      .replace(/(<p class="hero-caption" id="hero-caption">).*?(<\/p>)/, (_, start, end) =>
        `${start}Canyon Modern${hero.light ? ` <span>·</span> ${escape(lightName(hero.light))}` : ''}${end}`)
  }
}
html = html.replace('</head>', head.join('\n') + '\n</head>')
writeFileSync(page, html)
