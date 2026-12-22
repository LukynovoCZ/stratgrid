const root = new URL(self.registration.scope)
const prefix = 'stratgrid-shell:' + root.pathname + ':'
const name = prefix + '__SHELL_VERSION__'
const offlinePaths = [
  './', 'brand/favicon.svg', 'brand/logo.svg', 'brand/logo-light.svg', 'manifest.webmanifest',
  'api/v1/dashboard.json', 'api/v1/configuration.json', 'maps/central-europe.geojson', 'maps/countries.geojson',
  'maps/czech-country.geojson', 'maps/czech-regions.geojson', 'maps/czech-districts.geojson',
  'maps/german-regions.geojson', 'maps/places.geojson', 'maps/rivers.geojson', 'maps/destinations.json',
  ...__SHELL_ASSETS__,
]

const dashboardPath = 'api/v1/dashboard.json'

function generation(data) {
  const stamp = Date.parse(data?.status?.generated_at)
  return data?.schema_version === '1.0' && data.statistics && Number.isFinite(stamp) &&
    ['events', 'alerts', 'briefing', 'categories', 'sources', 'regions'].every(key => Array.isArray(data[key]))
    ? stamp : null
}

// Never replace an offline dashboard with an invalid body or an older release.
// Serialize the check and write across concurrent tabs controlled by this worker.
let savingDashboard = Promise.resolve()
async function save(cache, request, response, path) {
  if (path.startsWith('api/v1/') && path.endsWith('.json')) {
    const data = await response.clone().json()
    if (path === dashboardPath) {
      const incoming = generation(data)
      if (incoming === null) return
      const previous = await cache.match(request)
      const stored = previous && generation(await previous.json().catch(() => null))
      if (stored != null && stored >= incoming) return
    } else if (path === 'api/v1/configuration.json' && !data?.map) return
    else if (/\/radiation(_daily)?\.json$/.test(path) && !Array.isArray(data)) return
    else if (path.endsWith('/radiation_history.json') && (!data || typeof data !== 'object' || Array.isArray(data))) return
  }
  await cache.put(request, response)
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(name)
    await cache.addAll(offlinePaths.map(path => new Request(new URL(path, root), {
      cache: path.startsWith('assets/') ? 'force-cache' : 'no-cache',
    })))
    const dashboard = await cache.match(new URL(dashboardPath, root))
    if (!dashboard || generation(await dashboard.json()) === null) throw new Error('Invalid offline dashboard')
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== name) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return
  const path = url.pathname.slice(root.pathname.length)
  const safeStatic = /^(assets|maps|brand)\//.test(path)
  const data = /^api\/v1\//.test(path) || /^(alerts|rss)\.xml$/.test(path)
  // A probe must always reflect reachability of the deployment.
  if (path === 'api/v1/status.json' || (!safeStatic && !data && request.mode !== 'navigate')) return
  event.respondWith((async () => {
    let cache, cached
    try {
      cache = await caches.open(name)
      cached = await cache.match(request)
    } catch {
      return fetch(request)
    }
    if (cached && safeStatic) return cached
    try {
      const response = await fetch(request)
      if (!response.ok) throw new Error('Resource unavailable')
      if (!url.search && (safeStatic || data || url.pathname === root.pathname)) {
        const copy = response.clone()
        // Cache storage pressure must not prevent a successful online read.
        const write = () => save(cache, request, copy, path)
        if (path === dashboardPath) {
          savingDashboard = savingDashboard.then(write).catch(() => undefined)
          event.waitUntil(savingDashboard)
        } else {
          event.waitUntil(write().catch(() => undefined))
        }
      }
      return response
    } catch {
      const fallback = cached ?? (request.mode === 'navigate' ? await cache.match(root.href) : undefined)
      if (!fallback) return Response.error()
      if (!data) return fallback
      const headers = new Headers(fallback.headers)
      headers.set('X-Stratgrid-Offline', '1')
      return new Response(fallback.body, { headers })
    }
  })())
})
