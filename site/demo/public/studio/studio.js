import './studio-preload.js'
import { heroShot, heroVideo, imageSources, lightName } from './studio-media.js'
import { floorPlan, roomSize } from './studio-plan.js'

const $ = id => document.getElementById(id)
const defaultHome = 'woodland-modern'
const number = new Intl.NumberFormat('en-US')
const phoneMediaSize = '(max-width: 430px) min(calc(100vw - 32px), 360px), (max-width: 680px) calc(100vw - 40px)'
const cardSizes = `${phoneMediaSize}, (max-width: 900px) 45vw, 605px`
const featureSizes = '(max-width: 330px) 90vw, (max-width: 680px) 46vw, (max-width: 1350px) 29vw, 403px'
const gallerySizes = '(max-width: 680px) calc(100vw - 72px), (max-width: 900px) and (pointer: coarse) 88vw, (max-width: 1350px) 29vw, 403px'
const sliderSizes = `${phoneMediaSize}, (max-width: 1200px) 86vw, 1040px`
const smallSliderSizes = `${phoneMediaSize}, (max-width: 1300px) 43vw, 614px`

function node(tag, className, ...children) {
  const element = document.createElement(tag)
  if (className) element.className = className
  element.append(...children)
  return element
}

function symbol(value) {
  const span = node('span', '', value)
  span.setAttribute('aria-hidden', 'true')
  return span
}

function link(text, url, className, mark, studio = false) {
  const anchor = node('a', className, text)
  anchor.href = url
  if (mark) anchor.append(' ', symbol(mark))
  if (studio) anchor.dataset.openStudio = ''
  return anchor
}

function studioLink(text, home, view, className = 'button') {
  const params = new URLSearchParams({ home })
  if (view) params.set('view', view)
  // The embed can switch homes, while a camera-specific preview needs its URL.
  return link(text, `app/?${params}`, className, '↗', !view || view === homeMap.get(home)?.view)
}

function setImage(image, shot, sizes, target) {
  const sources = imageSources(shot.files, target)
  if (!sources) return
  image.sizes = sizes
  image.srcset = sources.srcset
  image.src = sources.src
}

function picture(shot, { sizes = featureSizes, width = 720, className = 'media', alt = '', eager = false } = {}) {
  const image = node('img', className)
  image.width = 1440
  image.height = 810
  image.alt = alt
  image.loading = eager ? 'eager' : 'lazy'
  image.decoding = 'async'
  setImage(image, shot, sizes, width)
  return image
}

function chips(parent, options, selected, onChange) {
  const buttons = options.map(([id, name]) => {
    const button = node('button', 'chip', name)
    button.type = 'button'
    button.setAttribute('aria-pressed', String(id === selected))
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button))
      onChange(id)
    })
    return button
  })
  parent.replaceChildren(...buttons)
}

function bindRange(surface, input, update, track = surface) {
  let gesture
  const setValue = (x, { left, width }) => {
    const fraction = Math.max(0, Math.min(1, (x - left) / width))
    input.value = String(Math.round(fraction * Number(input.max || 100)))
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  input.addEventListener('input', update)
  update()

  surface.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return
    const drag = event.pointerType === 'mouse'
    gesture = { x: event.clientX, y: event.clientY, drag, rect: track.getBoundingClientRect() }
    surface.setPointerCapture(event.pointerId)
    if (drag) setValue(event.clientX, gesture.rect)
  })
  surface.addEventListener('pointermove', event => {
    if (!gesture || !event.isPrimary) return
    const dx = Math.abs(event.clientX - gesture.x)
    const dy = Math.abs(event.clientY - gesture.y)
    gesture.drag ||= dx > 8 && dx > dy * 1.4
    if (gesture.drag) setValue(event.clientX, gesture.rect)
  })
  surface.addEventListener('pointerup', event => {
    if (!gesture || !event.isPrimary) return
    if (gesture.drag || Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) <= 8) {
      setValue(event.clientX, gesture.rect)
      input.focus({ preventScroll: true })
    }
    gesture = null
  })
  surface.addEventListener('lostpointercapture', event => {
    if (event.isPrimary) gesture = null
  })
}

function comparison(pair, sizes = sliderSizes) {
  const el = node('div', 'comparison')
  const slider = node('div', 'slider range-surface')
  const before = picture(pair.before, { sizes, className: 'slider-image' })
  const after = picture(pair.after, { sizes, className: 'slider-image slider-after' })
  const handle = node('div', 'slider-handle', symbol('‹ ›'))
  const input = node('input')
  input.type = 'range'
  input.value = '50'
  input.setAttribute('aria-label', `Compare ${pair.beforeLabel} and ${pair.afterLabel}`)
  function update() {
    slider.style.setProperty('--position', `${input.value}%`)
    input.setAttribute('aria-valuetext', `${input.value}% ${pair.beforeLabel}, ${100 - Number(input.value)}% ${pair.afterLabel}`)
  }
  slider.append(before, after, handle, input)
  bindRange(slider, input, update)
  const label = (side, name) => node('div', '', node('small', 'eyebrow', side), name)
  el.append(slider, node('div', 'slider-labels', label('Before', pair.beforeLabel), label('After', pair.afterLabel)))
  return el
}

function timeSlider(shots) {
  const slider = node('div', 'slider')
  const layers = shots.map(shot => picture(shot, { sizes: smallSliderSizes, className: 'slider-image' }))
  const indicator = node('div', 'time-indicator')
  slider.append(...layers, indicator)
  const input = node('input', 'time-range')
  input.type = 'range'
  input.min = '0'
  input.max = '200'
  input.step = '1'
  input.value = '0'
  input.setAttribute('aria-label', 'Change time of day')
  const track = node('div', 'time-track')
  const control = node('div', 'time-control range-surface', track, input)
  function update() {
    const value = Number(input.value)
    track.style.setProperty('--position', `${value / 2}%`)
    // The golden-hour image remains the base. Daylight fades over it, then dusk.
    layers[1].style.opacity = Math.min(1, value / 100)
    layers[2].style.opacity = Math.max(0, (value - 100) / 100)
    const light = lightName(shots[Math.round(value / 100)].light)
    indicator.textContent = light
    input.setAttribute('aria-valuetext', light)
  }
  bindRange(control, input, update, track)
  const labels = node('div', 'slider-labels time-labels', ...shots.map(shot => node('span', '', lightName(shot.light))))
  labels.setAttribute('aria-hidden', 'true')
  return [slider, control, labels]
}

const homeMap = new Map()
const shotMap = new Map()
const shotLists = new Map()
const renderIds = new Map()
const renderPairs = new Map()
const fallbackPairs = new Map()
let galleryShots = []
let currentGallery = []
let galleryFocus
let currentPhoto
let touchStart
let shownHome
let releaseHomeVideo
const heroVideos = new Map()
const lightbox = $('lightbox')
const lightboxStage = $('lightbox-stage')

function loadCatalog(manifest, isRender) {
  for (const entry of manifest?.homes ?? []) {
    const home = homeMap.get(entry.id)
    if (!home) continue
    const motion = isRender && heroVideo(entry)
    if (motion) heroVideos.set(home.id, motion)
    const list = shotLists.get(home.id) ?? []
    const imported = []
    const renderId = renderIds.get(home.id) ?? new Set()
    for (const raw of entry.shots ?? []) {
      if (!['exterior', 'interior'].includes(raw.kind) || !/^[a-z0-9_-]+$/i.test(raw.id) || !imageSources(raw.files, 720)) continue
      const key = `${home.id}/${raw.id}`
      const alt = typeof raw.alt === 'string' && entry.name ? raw.alt.replaceAll(entry.name, home.name) : `${home.name}, ${raw.space}`
      const shot = { ...raw, key, home, alt }
      shotMap.set(key, shot)
      imported.push(shot)
      if (isRender) renderId.add(key)
    }
    if (isRender) renderIds.set(home.id, renderId)
    shotLists.set(home.id, [...imported, ...list.filter(shot => !imported.some(other => other.id === shot.id))])
  }
  for (const entry of manifest?.pairs ?? []) {
    const get = id => shotMap.get(`${entry.home}/${id}`)
    const before = get(entry.before)
    const after = get(entry.after)
    if (!before || !after || before.kind !== after.kind) continue
    if (isRender && (!renderIds.get(entry.home)?.has(before.key) || !renderIds.get(entry.home).has(after.key))) continue
    const pairs = isRender ? renderPairs : fallbackPairs
    const middle = get(entry.middle)
    const mode = before.kind === 'interior' ? 'interior' : before.light !== after.light ? 'time' : 'exterior'
    const list = pairs.get(entry.home) ?? {}
    list[mode] = {
      before, after, middle,
      beforeLabel: entry.beforeLabel || before.style || lightName(before.light),
      afterLabel: entry.afterLabel || after.style || lightName(after.light),
    }
    pairs.set(entry.home, list)
  }
}

function displayShots(home) {
  // Keep fallback rooms available for a partial render batch, and replace
  // equivalent views once the corresponding production still is present.
  const all = shotLists.get(home) ?? []
  const rendered = all.filter(shot => renderIds.get(home)?.has(shot.key))
  const matching = shot => rendered.some(other =>
    other.kind === shot.kind && (!shot.light || other.light === shot.light)
    && (other.id === shot.id || other.space?.toLowerCase() === shot.space?.toLowerCase()))
  return all.filter(shot => renderIds.get(home)?.has(shot.key) || !matching(shot))
}

function homeHero(home) {
  return heroShot(shotLists.get(home)) ?? shotLists.get(home)?.find(shot => shot.kind === 'exterior')
}

function findShot(home, ...ids) {
  for (const id of ids) {
    const shot = shotMap.get(`${home}/${id}`)
    if (shot) return shot
  }
  return homeHero(home)
}

function customCards() {
  const featureCards = [
    ['Exterior materials', 'Swap cladding, roofing and trim.', defaultHome, 'hero', ['material', 'hero']],
    ['Interior finishes', 'Try a different palette, wall by wall.', defaultHome, 'great', ['great', 'fallback-great']],
    ['Furniture', 'Move pieces and try new arrangements.', 'aspen', 'great', ['great', 'fallback-great']],
    ['Walls and rooms', 'Draw a floor plan on a blank lot.', null, null, []],
    ['Time of day', 'See how light changes the same home.', defaultHome, 'hero', ['dusk', 'fallback-dusk']],
    ['Site and landscaping', 'Explore the lot, terraces and planting.', defaultHome, 'aerial', ['aerial', 'fallback-aerial']],
  ]
  $('custom-grid').replaceChildren(...featureCards.map(([title, description, home, view, shots]) => {
    const card = home ? studioLink('', home, view, 'custom-card') : link('', 'app/?start=new', 'custom-card', null, true)
    card.replaceChildren()
    if (home) {
      const shot = findShot(home, ...shots)
      if (shot) card.append(picture(shot))
    } else {
      const level = homeMap.get(defaultHome).levels[0]
      const preview = node('div', 'media custom-plan', floorPlan(level))
      preview.setAttribute('aria-hidden', 'true')
      card.append(preview)
    }
    card.append(node('div', 'custom-copy', node('h3', '', title, symbol('↗')), node('p', '', description)))
    return card
  }))
}

function showDemos() {
  const fallback = fallbackPairs.get(defaultHome)
  const rendered = renderPairs.get(defaultHome)
  const light = rendered?.time
  // A midday view at another camera angle can't be cross-faded as time.
  const matchingDay = light && (light.middle ?? shotLists.get(defaultHome)?.find(shot =>
    renderIds.get(defaultHome)?.has(shot.key) && shot.light === 'day' && shot.space === light.before.space))
  const time = matchingDay && light.before.space === light.after.space ? { ...light, middle: matchingDay } : fallback?.time
  if (time?.middle) $('time-demo').replaceChildren(
    node('h3', '', 'Change the time of day'),
    ...timeSlider([time.before, time.middle, time.after]),
  )
  const material = rendered?.exterior ?? fallback?.exterior
  const interior = rendered?.interior ?? fallback?.interior
  if (material) {
    const title = node('h3', '', 'Swap the exterior finish')
    const preview = node('div', '', comparison(material, smallSliderSizes))
    const panel = $('material-demo')
    panel.replaceChildren(title, preview)
    if (interior) {
      const filters = node('div', 'chips demo-filters')
      filters.setAttribute('role', 'group')
      filters.setAttribute('aria-label', 'Finish preview')
      chips(filters, [['exterior', 'Exterior'], ['interior', 'Interior']], 'exterior', mode => {
        title.textContent = `Swap the ${mode} finish`
        preview.replaceChildren(comparison(mode === 'interior' ? interior : material, smallSliderSizes))
      })
      panel.append(filters)
    }
  }
}

function homeCards() {
  $('homes-grid').replaceChildren(...Array.from(homeMap.values(), home => {
    const parts = [`${number.format(home.area)} sq ft`, `${home.beds} ${home.beds === 1 ? 'bed' : 'beds'}`, `${home.baths} ${home.baths === 1 ? 'bath' : 'baths'}`]
    const explore = link('Explore home', `#home/${home.id}`, 'text-link', '→')
    explore.setAttribute('aria-label', `Explore ${home.name}`)
    const customize = studioLink('Customize in 3D', home.id, home.view, 'text-link')
    customize.setAttribute('aria-label', `Customize ${home.name} in 3D`)
    const copy = node('div', 'home-card-copy', node('p', 'eyebrow', home.style), node('h3', '', home.name),
      node('p', 'facts', parts.join(' · ')), node('div', 'home-card-links', explore, customize))
    const card = node('article', 'home-card')
    const shot = homeHero(home.id)
    if (shot) card.append(picture(shot, { sizes: cardSizes }))
    card.append(copy)
    return card
  }))
}

function showCompare(id) {
  const rendered = renderPairs.get(id)
  const fallback = fallbackPairs.get(id)
  const modes = [
    ['exterior', 'Exterior finishes', rendered?.exterior ?? fallback?.exterior],
    ['interior', 'Interior finishes', rendered?.interior ?? fallback?.interior],
  ].filter(([, , pair]) => pair)
  const home = homeMap.get(id)
  const frame = node('div', 'compare-frame')
  const result = node('div')
  function update(mode) {
    const pair = modes.find(([key]) => key === mode)?.[2]
    result.replaceChildren(pair ? comparison(pair) : node('p', 'slider-note', 'This home’s side-by-side stills are being prepared.'))
  }
  if (modes.length > 1) {
    const group = node('div', 'chips compare-modes')
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', 'Compare by finish type')
    chips(group, modes.map(([key, label]) => [key, label]), modes[0][0], update)
    frame.append(group)
  }
  update(modes[0]?.[0])
  frame.append(result, studioLink(`Customize ${home.name}`, id, home.view))
  $('compare-preview').replaceChildren(frame)
}

function galleryCard(shot) {
  const button = node('button', 'gallery-card', picture(shot, { sizes: gallerySizes }))
  button.type = 'button'
  button.setAttribute('aria-haspopup', 'dialog')
  const expand = node('span', 'gallery-expand', '⤢')
  expand.setAttribute('aria-hidden', 'true')
  button.append(expand, node('span', 'gallery-meta', [shot.home.name, lightName(shot.light)].filter(Boolean).join(' · ')),
    node('strong', 'gallery-title', shot.space), node('span', 'gallery-style', shot.style ?? ''))
  button.addEventListener('click', () => {
    galleryFocus = button
    openPhoto(shot, currentGallery)
  })
  return button
}

const galleryGrid = $('gallery-grid')
const galleryNav = $('gallery-nav')
const galleryPrev = $('gallery-prev')
const galleryNext = $('gallery-next')
let galleryIndex = 0

function updateGalleryProgress() {
  const first = galleryGrid.children[0]
  const second = galleryGrid.children[1]
  const step = second ? second.offsetLeft - first.offsetLeft : 0
  galleryIndex = step > 0 ? Math.round(galleryGrid.scrollLeft / step) : 0
  $('gallery-progress').textContent = `${galleryIndex + 1} / ${currentGallery.length}`
  $('gallery-bar').value = galleryIndex + 1
  galleryPrev.disabled = galleryIndex === 0
  galleryNext.disabled = galleryIndex >= currentGallery.length - 1
}

function moveGallery(direction) {
  const card = galleryGrid.children[galleryIndex + direction]
  if (!card) return
  galleryGrid.scrollTo({ left: card.offsetLeft, behavior: 'instant' })
}

galleryGrid.addEventListener('scroll', updateGalleryProgress, { passive: true })
galleryPrev.addEventListener('click', () => moveGallery(-1))
galleryNext.addEventListener('click', () => moveGallery(1))
window.addEventListener('resize', updateGalleryProgress)

function showGallery(filter) {
  currentGallery = galleryShots.filter(shot => filter === 'all' || shot.kind === filter || shot.home.id === filter)
  $('gallery-count').textContent = `${currentGallery.length} ${currentGallery.length === 1 ? 'image' : 'images'}`
  galleryGrid.replaceChildren(...currentGallery.map(galleryCard))
  galleryGrid.scrollTo({ left: 0, behavior: 'instant' })
  galleryNav.hidden = currentGallery.length < 2
  $('gallery-bar').max = currentGallery.length || 1
  updateGalleryProgress()
}

let photoList
function drawPhoto(shot, list) {
  currentPhoto = shot
  photoList = list.includes(shot) ? list : galleryShots.includes(shot) ? galleryShots : [shot, ...galleryShots]
  const index = photoList.indexOf(shot)
  const image = $('lightbox-image')
  setImage(image, shot, '(max-width: 680px) 92vw, 1090px', 1200)
  image.alt = shot.alt
  $('lightbox-count').textContent = `${index + 1} of ${photoList.length}`
  $('lightbox-kicker').textContent = [shot.home.name, lightName(shot.light)].filter(Boolean).join(' · ')
  $('lightbox-title').textContent = shot.space
  $('lightbox-style').textContent = shot.style ?? ''
  $('lightbox-share').textContent = 'Copy link'
  for (const button of lightbox.querySelectorAll('[data-direction]')) button.disabled = photoList.length < 2
  if (!lightbox.open) lightbox.showModal()
}

function openPhoto(shot, list) {
  history.pushState({ cubyPhoto: true }, '', `#image/${shot.key}`)
  drawPhoto(shot, list)
}

function changePhoto(direction) {
  if (!currentPhoto || !photoList.length) return
  const index = (photoList.indexOf(currentPhoto) + direction + photoList.length) % photoList.length
  const next = photoList[index]
  history.replaceState(history.state, '', `#image/${next.key}`)
  drawPhoto(next, photoList)
}

function closePhoto() {
  if (history.state?.cubyPhoto) history.back()
  else {
    history.replaceState(null, '', '#gallery')
    syncRoute()
    $('gallery').scrollIntoView()
  }
}

lightbox.addEventListener('cancel', event => { event.preventDefault(); closePhoto() })
lightbox.addEventListener('click', event => {
  if (event.target === lightbox || event.target.closest('[data-lightbox-close]')) closePhoto()
  const direction = event.target.closest('[data-direction]')?.dataset.direction
  if (direction) changePhoto(Number(direction))
})
lightbox.addEventListener('keydown', event => {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
  event.preventDefault()
  changePhoto(event.key === 'ArrowRight' ? 1 : -1)
})
lightboxStage.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.pointerType !== 'touch') return
  touchStart = [event.clientX, event.clientY]
  lightboxStage.setPointerCapture(event.pointerId)
})
lightboxStage.addEventListener('pointercancel', () => { touchStart = null })
lightboxStage.addEventListener('pointerup', event => {
  if (!touchStart || event.pointerType !== 'touch') return
  const dx = event.clientX - touchStart[0]
  const dy = event.clientY - touchStart[1]
  touchStart = null
  if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.4) changePhoto(dx < 0 ? 1 : -1)
})
$('lightbox-share').addEventListener('click', async event => {
  const button = event.currentTarget
  try {
    await navigator.clipboard.writeText(location.href)
    button.textContent = 'Link copied'
    $('share-status').textContent = 'Link copied to the clipboard.'
  } catch {
    // Clipboard access can be unavailable on plain HTTP preview servers.
    window.prompt('Copy this image link', location.href)
  }
})

function homePlan(home) {
  const shell = node('div', 'plan-shell')
  const diagram = node('div')
  const picker = node('select')
  picker.id = 'room-picker'
  const label = node('label', '', 'Room')
  label.htmlFor = picker.id
  const details = node('p', '', 'Select a room to see its size.')
  details.setAttribute('role', 'status')
  let level
  function selectRoom(id) {
    picker.value = id
    const room = level.rooms.find(candidate => candidate.id === id)
    details.textContent = room ? roomSize(room) : 'Select a room to see its size.'
    for (const group of diagram.querySelectorAll('[data-room]')) {
      group.setAttribute('aria-pressed', String(group.dataset.room === id))
    }
  }
  function setLevel(id) {
    level = home.levels.find(candidate => candidate.id === id)
    const options = level.rooms.map(room => {
      const option = node('option', '', room.name)
      option.value = room.id
      return option
    })
    const placeholder = node('option', '', 'Choose a room')
    placeholder.value = ''
    picker.replaceChildren(placeholder, ...options)
    diagram.replaceChildren(floorPlan(level, selectRoom))
    selectRoom('')
  }
  if (home.levels.length > 1) {
    const controls = node('div', 'chips')
    controls.setAttribute('role', 'group')
    controls.setAttribute('aria-label', 'Floor plan levels')
    chips(controls, home.levels.map(level => [level.id, level.name]), home.levels[0].id, setLevel)
    shell.append(node('div', 'plan-top', controls))
  }
  picker.addEventListener('change', () => selectRoom(picker.value))
  setLevel(home.levels[0].id)
  shell.append(diagram, node('div', 'room-controls', node('div', 'room-picker', label, picker), details))
  return shell
}

function detailSection(title, description, content) {
  const heading = node('h2', '', title)
  const intro = node('header', 'section-head', heading, node('p', '', description))
  return node('section', 'wrap section ruled', intro, content)
}

function finishSwatches(home) {
  return node('div', 'finish-grid', ...home.finishes.map(group => {
    const list = node('ul', 'swatches')
    for (const finish of group.options) {
      const swatch = node('span', 'swatch')
      swatch.setAttribute('aria-hidden', 'true')
      swatch.style.background = Array.isArray(finish.color)
        ? `linear-gradient(135deg, ${finish.color[0]} 33%, ${finish.color[1]} 33% 66%, ${finish.color[2]} 66%)`
        : finish.color
      const option = node('li', finish.standard ? 'standard' : '', swatch, finish.name)
      if (finish.standard) option.append(node('small', '', 'Standard'))
      list.append(option)
    }
    return node('section', 'finish-group', node('h3', '', group.name), list)
  }))
}

function attachHeroVideo(layer, media) {
  if (!media) return
  const desktop = matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-data: reduce)')
  const network = navigator.connection
  const video = node('video', 'hero-motion')
  video.muted = video.defaultMuted = video.loop = video.playsInline = true
  video.preload = 'none'
  video.setAttribute('aria-hidden', 'true')
  const toggle = node('button', 'hero-motion-toggle', 'Pause video')
  toggle.type = 'button'
  toggle.hidden = true
  let pausedByUser = false
  let frameReady = false
  let visible = false
  const stop = () => {
    frameReady = false
    video.pause()
    video.removeAttribute('data-playing')
    video.removeAttribute('poster')
    video.replaceChildren()
    video.load()
    toggle.hidden = true
  }
  const update = () => {
    if (!desktop.matches || reduced.matches || network?.saveData) {
      if (video.childElementCount) stop()
      return
    }
    if (!visible || document.hidden) {
      video.pause()
      return
    }
    if (!video.childElementCount) {
      video.poster = media.poster
      for (const [src, type] of [[media.webm, 'video/webm'], [media.mp4, 'video/mp4']]) {
        const source = node('source')
        source.src = src
        source.type = type
        video.append(source)
      }
    }
    if (!pausedByUser) void video.play().catch(() => {})
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= 0.15
    update()
  }, { threshold: 0.15 })
  video.addEventListener('playing', () => {
    frameReady = true
    video.setAttribute('data-playing', '')
    toggle.textContent = 'Pause video'
    toggle.hidden = false
  })
  video.addEventListener('pause', () => {
    if (frameReady) toggle.textContent = 'Play video'
  })
  toggle.addEventListener('click', () => {
    pausedByUser = !video.paused
    if (pausedByUser) video.pause()
    else update()
  })
  layer.prepend(video)
  layer.append(toggle)
  observer.observe(layer)
  desktop.addEventListener('change', update)
  reduced.addEventListener('change', update)
  network?.addEventListener?.('change', update)
  document.addEventListener('visibilitychange', update)
  return () => {
    observer.disconnect()
    desktop.removeEventListener('change', update)
    reduced.removeEventListener('change', update)
    network?.removeEventListener?.('change', update)
    document.removeEventListener('visibilitychange', update)
    if (video.childElementCount) stop()
  }
}

function renderHome(home) {
  const hero = homeHero(home.id)
  const title = node('h1', '', home.name)
  title.tabIndex = -1
  const facts = node('dl', 'home-facts', ...[
    ['Living area', `${number.format(home.area)} sq ft`], ['Beds', home.beds], ['Baths', home.baths], ['Levels', home.stories],
  ].map(([label, value]) => node('div', '', node('dt', '', label), node('dd', '', String(value)))))
  const top = node('section', 'wrap home-hero',
    link('← All homes', '#homes', 'back-link'),
    node('div', 'home-heading', node('div', '', node('p', 'eyebrow', home.style), title),
      node('div', 'actions', studioLink('Design your own', home.id, home.view, 'button button-orange'))))
  if (hero) {
    const layer = node('div', 'home-figure-media',
      picture(hero, { sizes: '(max-width: 1440px) 88vw, 1248px', width: 1440, alt: hero.alt, eager: true }))
    releaseHomeVideo = attachHeroVideo(layer, heroVideos.get(home.id))
    top.append(node('figure', 'home-figure',
      layer,
      node('figcaption', '', [hero.space, lightName(hero.light)].filter(Boolean).join(' · '))))
  }
  top.append(node('div', 'home-intro', node('div', '', node('p', 'home-tagline', home.tagline), node('p', '', home.description)), facts))
  const plan = detailSection('Floor plan', 'Select a room on the plan or use the room menu to see its dimensions.', homePlan(home))
  const finishes = detailSection('Finish options', 'Standard finishes are marked for this home. Try the other options in Cuby Studio.', finishSwatches(home))
  const ctaBand = node('section', 'blank-band', node('div', 'wrap band-inner',
    node('div', '', node('p', 'eyebrow', home.name), node('h2', '', 'Design your own'),
      node('p', '', 'Open this floor plan in Cuby Studio and make it yours.')),
    studioLink('Design your own', home.id, home.view, 'button button-orange')))
  $('home-page').replaceChildren(top, plan, finishes, ctaBand)
  return title
}

const pageHeader = document.querySelector('.header')
const hero = document.querySelector('.hero')
const mobileCta = document.querySelector('.mobile-cta')
const landing = $('landing')

function updateNavigation() {
  const heroBottom = hero.getBoundingClientRect().bottom
  pageHeader.classList.toggle('is-scrolled', landing.hidden ? scrollY > 24 : heroBottom <= pageHeader.offsetHeight)
  mobileCta.classList.toggle('is-visible', landing.hidden || heroBottom <= 0)
}

window.addEventListener('scroll', updateNavigation, { passive: true })
window.addEventListener('resize', updateNavigation)

function syncRoute() {
  const hash = location.hash
  const photo = hash.startsWith('#image/') && shotMap.get(hash.slice(7))
  if (photo) {
    if (currentPhoto !== photo || !lightbox.open) drawPhoto(photo, currentGallery)
  } else if (lightbox.open) {
    lightbox.close()
    galleryFocus?.focus({ preventScroll: true })
    galleryFocus = null
    currentPhoto = null
  }

  // Studio and photo overlays leave the active landing/home view in place.
  if (hash === '#studio' || photo) return
  const home = hash.startsWith('#home/') && homeMap.get(hash.slice(6))
  if (home && shownHome !== home.id) {
    releaseHomeVideo?.()
    shownHome = home.id
    const title = renderHome(home)
    $('landing').hidden = true
    $('home-page').hidden = false
    document.title = `${home.name} | Cuby Studio`
    window.scrollTo(0, 0)
    title.focus({ preventScroll: true })
  } else if (!home && shownHome) {
    releaseHomeVideo?.()
    releaseHomeVideo = undefined
    shownHome = null
    $('landing').hidden = false
    $('home-page').hidden = true
    document.title = 'Cuby Studio | Design your Cuby home in 3D'
    const section = hash ? $(hash.slice(1)) : null
    if (section) section.scrollIntoView()
    else window.scrollTo(0, 0)
  }
  updateNavigation()
}

async function json(path) {
  const response = await fetch(path)
  if (!response.ok) throw new Error(`Could not load ${path}`)
  return response.json()
}

async function init() {
  const renderManifest = document.querySelector('link[data-render-manifest]')?.href
  const [homes, fallback, renders] = await Promise.all([
    json('data/homes.json'), json('data/fallback-shots.json'),
    renderManifest ? json(renderManifest).catch(() => null) : null,
  ])
  for (const home of homes) homeMap.set(home.id, home)
  loadCatalog(fallback, false)
  if (renders) loadCatalog(renders, true)
  attachHeroVideo($('hero-image').parentElement, heroVideos.get(defaultHome))
  galleryShots = homes.flatMap(home => displayShots(home.id).filter(shot => shot.gallery !== false))
  // Mix interior and exterior views in the first rows across the collection.
  const firstPhotos = homes.flatMap(home => {
    const photos = galleryShots.filter(shot => shot.home === home)
    return [photos.find(shot => shot.kind === 'exterior'), photos.find(shot => shot.kind === 'interior')].filter(Boolean)
  })
  galleryShots = [...firstPhotos, ...galleryShots.filter(shot => !firstPhotos.includes(shot))]
  customCards()
  showDemos()
  homeCards()
  const homeFilters = homes.map(home => [home.id, home.name])
  chips($('compare-filters'), homeFilters, defaultHome, showCompare)
  showCompare(defaultHome)
  chips($('gallery-filters'), [['all', 'All'], ['exterior', 'Exteriors'], ['interior', 'Interiors'], ...homeFilters], 'all', showGallery)
  showGallery('all')

  window.addEventListener('popstate', syncRoute)
  window.addEventListener('hashchange', syncRoute)
  syncRoute()
  // Hash navigation can run before the collection's variable heights exist.
  if (/^#(?:homes|compare|gallery)$/.test(location.hash)) $(location.hash.slice(1)).scrollIntoView()
}

init().catch(error => {
  $('data-error').hidden = false
  console.error('Cuby Studio collection', error)
})
