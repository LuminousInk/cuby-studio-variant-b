const $ = id => document.getElementById(id)
const qs = new URLSearchParams(location.search)
const bootHome = 'woodland-modern'
const frameUrl = new URL(`app/?embed=1&preload=1&home=${bootHome}`, location.href)
const studioHash = '#studio'
const phases = { data: 'Loading home data', assets: 'Loading materials and furniture', scene: 'Building the scene', shaders: 'Preparing the first frame' }

const layer = $('studio-layer')
const wait = $('studio-wait')
const progressBar = $('wait-progress')
const pageSurfaces = document.querySelectorAll('body > .header, body > main, body > .footer, body > .mobile-cta, body > .skip')
let frame
let state = 'idle'
let timer
let percent = 0
let phase = 'data'
let pending
let trigger
let previousHash = ''
let openedHome = bootHome

function canWarmNetwork() {
  const connection = navigator.connection
  return !!connection
    && !qs.has('nopreload')
    && navigator.onLine
    && document.visibilityState === 'visible'
    && !matchMedia('(prefers-reduced-data: reduce)').matches
    && !connection.saveData
    && !connection.metered
    && !['cellular', 'bluetooth', 'none'].includes(connection.type)
    && !/^(slow-)?[23]g$/.test(connection.effectiveType ?? '')
}

function qualifies() {
  return canWarmNetwork()
    && (navigator.deviceMemory ?? 4) >= 4
    && (navigator.hardwareConcurrency ?? 4) >= 4
}

function status(next) {
  state = next
  $('studio-status').dataset.state = state
  const labels = { idle: 'Interactive 3D studio', loading: `Loading the studio ${percent}%`, ready: 'Studio ready', fallback: 'Opens in this tab' }
  $('status-text').textContent = labels[state]
  if (state === 'loading') {
    $('wait-status').textContent = `${phases[phase]} · ${percent}%`
    progressBar.value = percent
  }
}

function send(message) {
  frame?.contentWindow?.postMessage({ source: 'cuby-site', ...message }, location.origin)
}

function hide() {
  pending = null
  if (wait.open) wait.close()
  if (layer.classList.contains('open')) {
    send({ type: 'hide' })
    layer.classList.remove('open')
    layer.inert = true
    document.body.classList.remove('studio-open')
    pageSurfaces.forEach(element => { element.inert = false })
  }
  trigger?.focus({ preventScroll: true })
  trigger = null
}

function close() {
  if (location.hash === studioHash) {
    if (history.state?.cubyStudio) history.back()
    else history.replaceState(null, '', previousHash || location.pathname + location.search)
  }
  hide()
}

function fallback() {
  clearTimeout(timer)
  const target = pending?.href
  frame?.remove()
  frame = undefined
  status('fallback')
  if (target) {
    hide()
    location.replace(target)
  }
}

function reveal() {
  if (!pending || state !== 'ready' || layer.classList.contains('open')) return
  const { home, startNew } = pending
  if (wait.open) wait.close()
  if (startNew) {
    send({ type: 'start-new' })
    openedHome = null
  } else if (home && openedHome !== home) {
    send({ type: 'switch-home', home })
    openedHome = home
  }
  pending = null
  pageSurfaces.forEach(element => { element.inert = true })
  layer.inert = false
  layer.classList.add('open')
  document.body.classList.add('studio-open')
  send({ type: 'reveal' })
  frame.focus({ preventScroll: true })
}

function handleHash() {
  if (location.hash !== studioHash) {
    if (pending || layer.classList.contains('open')) hide()
    return
  }
  if (layer.classList.contains('open')) return
  pending ??= { href: new URL('app/', location.href).href, home: null, startNew: false }
  if (state === 'ready') reveal()
  else if (state === 'fallback' || (state === 'idle' && !qualifies())) fallback()
  else {
    if (state === 'idle' && trigger) begin()
    if (!wait.open) wait.showModal()
  }
}

function prefetch() {
  const entries = document.querySelector('meta[name="cuby-app-chunks"]')?.content.split(' ')
  for (const href of entries ?? []) {
    const link = document.createElement('link')
    link.rel = 'prefetch'
    link.href = href
    link.fetchPriority = 'low'
    document.head.append(link)
  }
}

function begin() {
  if (state !== 'idle') return
  if (!qualifies()) {
    if (canWarmNetwork()) prefetch()
    if (pending) fallback()
    else status('fallback')
    return
  }
  frame = document.createElement('iframe')
  frame.title = 'Cuby Studio 3D configurator'
  frame.allow = 'fullscreen; clipboard-write'
  frame.src = frameUrl.href
  frame.addEventListener('error', fallback)
  status('loading')
  layer.prepend(frame)
  timer = setTimeout(fallback, 25_000)
}

window.addEventListener('message', event => {
  if (!frame || event.origin !== location.origin || event.source !== frame.contentWindow) return
  const message = event.data
  if (message?.source !== 'cuby-studio') return
  if (message.type === 'progress' && state === 'loading' && Object.hasOwn(phases, message.phase) && Number.isFinite(message.pct)) {
    const next = Math.round(Math.min(100, Math.max(0, message.pct)))
    if (next < percent || (next === percent && phase === message.phase)) return
    percent = next
    phase = message.phase
    clearTimeout(timer)
    timer = setTimeout(fallback, 45_000)
    status('loading')
  } else if (message.type === 'ready' && state === 'loading') {
    clearTimeout(timer)
    openedHome = typeof message.home === 'string' ? message.home : bootHome
    status('ready')
    reveal()
  } else if (message.type === 'close' && layer.classList.contains('open')) {
    close()
  } else if (message.type === 'error') {
    if (layer.classList.contains('open')) {
      pending = { href: new URL(openedHome ? `app/?home=${encodeURIComponent(openedHome)}` : 'app/?start=new', location.href).href }
    }
    fallback()
  }
})

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-open-studio]')
  if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const url = new URL(link.href)
  if (url.origin !== location.origin || url.pathname !== frameUrl.pathname) return
  const specific = url.searchParams.has('home') || url.searchParams.get('start') === 'new'
  if (state !== 'ready' && (specific || state === 'fallback' || (state === 'idle' && !qualifies()))) return
  event.preventDefault()
  pending = { href: link.href, home: url.searchParams.get('home'), startNew: url.searchParams.get('start') === 'new' }
  trigger = link
  previousHash = location.hash
  if (location.hash !== studioHash) history.pushState({ cubyStudio: true }, '', studioHash)
  handleHash()
})

window.addEventListener('popstate', handleHash)
window.addEventListener('hashchange', handleHash)
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && layer.classList.contains('open')) {
    event.preventDefault()
    close()
  }
})
wait.addEventListener('cancel', event => { event.preventDefault(); close() })
$('studio-exit').addEventListener('click', close)
$('keep-exploring').addEventListener('click', close)
$('cancel-studio-wait').addEventListener('click', close)

function queueWarmup() {
  if ('requestIdleCallback' in window) requestIdleCallback(begin, { timeout: 1500 })
  else setTimeout(begin, 0)
}

function onLoad() {
  if (!canWarmNetwork()) {
    if (pending) fallback()
    else status('fallback')
    return
  }
  if (performance.getEntriesByName('first-contentful-paint', 'paint').length) queueWarmup()
  else if (window.PerformanceObserver?.supportedEntryTypes?.includes('paint')) {
    const observer = new PerformanceObserver(list => {
      if (!list.getEntriesByName('first-contentful-paint').length) return
      observer.disconnect()
      queueWarmup()
    })
    observer.observe({ type: 'paint', buffered: true })
  } else requestAnimationFrame(() => requestAnimationFrame(queueWarmup))
}
if (document.readyState === 'complete') onLoad()
else window.addEventListener('load', onLoad, { once: true })
handleHash()
