// The build fills in the version and file list (see vite.config.ts).
const CACHE = 'lumi-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('lumi-') && key !== CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request))
})

/** Newest page when online, saved page when offline or on a very slow connection. */
async function page(request) {
  const saved = await caches.match('./')
  if (!saved) return fetch(request)
  const slow = new Promise((resolve) => setTimeout(() => resolve(saved), 3000))
  return Promise.race([fetch(request).then((r) => (r.ok ? r : saved), () => saved), slow])
}

async function file(request) {
  const saved = await caches.match(request)
  if (saved) return saved
  const response = await fetch(request)
  if (response.ok && request.url.includes('/assets/')) {
    const copy = response.clone()
    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {})
  }
  return response
}
