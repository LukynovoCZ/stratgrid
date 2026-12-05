const root = new URL(self.registration.scope)
const prefix = 'stratgrid-shell:' + root.pathname + ':'
const name = prefix + 'v4'

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(name)
    const offlinePaths = [
      './', 'brand/favicon.svg', 'brand/logo.svg', 'brand/logo-light.svg', 'manifest.webmanifest',
      'api/v1/dashboard.json', 'api/v1/configuration.json', 'maps/countries.geojson', 'maps/czech-country.geojson',
      'maps/czech-regions.geojson', 'maps/czech-districts.geojson', 'maps/german-regions.geojson', 'maps/places.geojson', 'maps/rivers.geojson',
      'maps/destinations.json',
    ]
    const manifest = await fetch(new URL('precache.json', root), { cache: 'no-cache' })
    if (manifest.ok) offlinePaths.push(...await manifest.json())
    await cache.addAll(offlinePaths.map(path => new URL(path, root).href))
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
  const safeStatic = /\/(?:assets|maps|brand)\//.test(url.pathname)
  const data = /\/api\/v1\//.test(url.pathname) || /\/(?:alerts|rss)\.xml$/.test(url.pathname)
  if (!safeStatic && !data && request.mode !== 'navigate') return
  event.respondWith((async () => {
    const cache = await caches.open(name)
    const cached = await cache.match(request)
    if (cached && safeStatic && /\/assets\//.test(url.pathname)) return cached
    try {
      const response = await fetch(request)
      if (response.ok) await cache.put(request, response.clone())
      return response
    } catch {
      return cached ?? (request.mode === 'navigate' ? await cache.match(root.href) : undefined) ?? Response.error()
    }
  })())
})
