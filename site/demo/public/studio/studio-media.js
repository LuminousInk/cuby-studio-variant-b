// The still renderer writes paths relative to img/. Also accept paths relative
// to the Studio page, so the catalog works under a static preview prefix.
export function shotFiles(files) {
  return Object.entries(files ?? {})
    .flatMap(([width, value]) => {
      if (typeof value !== 'string' || !/^\d{2,4}$/.test(width)) return []
      let path = value.replace(/^\/?studio\//, '').replace(/^\.\//, '')
      if (!path.startsWith('img/')) path = 'img/' + path
      if (!/^img\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:webp|jpe?g|png|avif)$/i.test(path)) return []
      return [[Number(width), path]]
    })
    .sort(([a], [b]) => a - b)
}

export function imageSources(files, target) {
  const candidates = shotFiles(files)
  if (!candidates.length) return null
  return {
    src: (candidates.find(([width]) => width >= target) ?? candidates.at(-1))[1],
    srcset: candidates.map(([width, path]) => `${path} ${width}w`).join(', '),
  }
}

export function lightName(value) {
  return ({ golden: 'Golden hour', day: 'Daylight', dusk: 'Dusk', night: 'Night' })[value] ?? (value || '')
}

export function heroShot(shots = []) {
  return shots.find(shot => shot.kind === 'exterior' && shot.id === 'hero' && shotFiles(shot.files).length)
}

export function heroVideo(entry) {
  const media = entry?.video
  if (!media || !/^[a-z0-9-]+$/.test(entry.id)) return null
  const base = entry.id + '/walkthrough'
  if (media.mp4 !== base + '.mp4' || media.webm !== base + '.webm'
      || media.poster !== base + '-poster.webp') return null
  return Object.fromEntries(Object.entries({ mp4: media.mp4, webm: media.webm, poster: media.poster })
    .map(([key, path]) => [key, 'img/' + path]))
}
