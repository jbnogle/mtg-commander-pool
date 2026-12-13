// Lets the app open with a weak signal: try the network first, fall back to the saved copy.
const CACHE = 'shell-v1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', e => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  e.respondWith(
    fetch(request)
      .then(res => {
        if (res.ok) {
          const copy = res.clone()
          e.waitUntil(caches.open(CACHE).then(c => c.put(request, copy)))
        }
        return res
      })
      .catch(async () => (await caches.match(request)) ?? Response.error()),
  )
})
