// NeuralFlow Service Worker - Static Asset Cache & Web Push Notifications

const CACHE_PREFIX = 'neuralflow-static-'
const CACHE_NAME = `${CACHE_PREFIX}v3`
const PRECACHE_URLS = [
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/favicon.svg',
  '/favicon.ico',
  '/favicon-32x32.png',
  '/favicon-16x16.png'
]

function isStaticAssetPath(pathname) {
  return (
    pathname.startsWith('/_nuxt/')
    || pathname === '/manifest.json'
    || pathname.startsWith('/favicon')
    || pathname === '/apple-touch-icon.png'
    || pathname.startsWith('/icon-')
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {
        // Ignore precache errors on weak networks so SW activation is never blocked
      })
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  )
})

// Lightweight Cache API strategy:
// - Never intercept /api/* or cross-origin requests
// - Cache-First for immutable Nuxt chunks & PWA icons/manifest
// - Network-First with cache fallback for HTML navigations
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  if (isStaticAssetPath(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached

        const response = await fetch(request)
        if (response && response.ok && response.type === 'basic') {
          cache.put(request, response.clone()).catch(() => {})
        }
        return response
      })
    )
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
          }
          return response
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME)
          return (await cache.match(request)) || (await cache.match('/')) || Response.error()
        })
    )
  }
})

// Listen for Web Push events from backend / QStash
self.addEventListener('push', (event) => {
  let data = {
    title: 'NeuralFlow Focus Session Completed! 🎯',
    body: 'Great job! Time for a recharge break.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    url: '/recovery',
    tag: 'neuralflow-timer'
  }

  if (event.data) {
    try {
      const parsed = event.data.json()
      data = { ...data, ...parsed }
    } catch {
      const text = event.data.text()
      if (text) data.body = text
    }
  }

  const iconUrl = !data.icon || data.icon === '/favicon.svg' ? '/icon-192.png' : data.icon
  const badgeUrl = !data.badge || data.badge === '/favicon.svg' ? '/icon-192.png' : data.badge

  const notificationOptions = {
    body: data.body,
    icon: iconUrl,
    badge: badgeUrl,
    tag: data.tag || 'neuralflow-timer',
    renotify: true,
    data: {
      url: data.url || '/recovery'
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title, notificationOptions)
  )
})

// Handle notification click to bring PWA window back to focus
self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const targetUrl = (event.notification.data && event.notification.data.url) ? event.notification.data.url : '/execute'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus()
          if ('navigate' in client) {
            return client.navigate(targetUrl)
          }
          return
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
    })
  )
})
