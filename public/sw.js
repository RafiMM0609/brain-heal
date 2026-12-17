// NeuralFlow Service Worker - Instant App Shell (SWR), Asset Cache & Web Push

const CACHE_PREFIX = 'neuralflow-'
const SHELL_CACHE = `${CACHE_PREFIX}shell-v6`
const ASSET_CACHE = `${CACHE_PREFIX}assets-v6`
const ACTIVE_CACHES = new Set([SHELL_CACHE, ASSET_CACHE])
const APP_SHELL_URL = '/'
const MAX_ASSET_CACHE_ENTRIES = 60

async function notifyClientsNewBuild() {
  try {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of clients) {
      client.postMessage({ type: 'NEURALFLOW_NEW_BUILD' })
    }
  } catch {
    // Ignore client messaging errors.
  }
}

async function trimAssetCache(cache) {
  try {
    const keys = await cache.keys()
    if (keys.length <= MAX_ASSET_CACHE_ENTRIES) return
    const excess = keys.length - MAX_ASSET_CACHE_ENTRIES
    await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)))
  } catch {
    // Ignore cache trim errors.
  }
}

const PRECACHE_URLS = [
  APP_SHELL_URL,
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/favicon.svg',
  '/favicon.ico',
  '/favicon-32x32.png',
  '/favicon-16x16.png'
]

function isImmutableChunkPath(pathname) {
  return pathname.startsWith('/_nuxt/')
}

function isStaticShellAsset(pathname) {
  return (
    pathname === '/manifest.json'
    || pathname.startsWith('/favicon')
    || pathname === '/apple-touch-icon.png'
    || pathname.startsWith('/icon-')
  )
}

function isHtmlResponse(response) {
  const ct = response.headers.get('content-type') || ''
  return response.ok && response.type === 'basic' && ct.includes('text/html')
}

async function revalidateAppShell(cache, cachedShellForCompare) {
  try {
    const fresh = await fetch(APP_SHELL_URL, { cache: 'no-cache' })
    if (isHtmlResponse(fresh)) {
      const freshForCompare = cachedShellForCompare ? fresh.clone() : null
      await cache.put(APP_SHELL_URL, fresh.clone())

      if (cachedShellForCompare && freshForCompare) {
        const [oldHtml, newHtml] = await Promise.all([
          cachedShellForCompare.text().catch(() => ''),
          freshForCompare.text().catch(() => '')
        ])
        if (oldHtml && newHtml && oldHtml !== newHtml) {
          await notifyClientsNewBuild()
        }
      }
    }
    return fresh
  } catch {
    return null
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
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
      .then(async (keys) => {
        const staleKeys = keys.filter((key) => key.startsWith(CACHE_PREFIX) && !ACTIVE_CACHES.has(key))
        await Promise.all(staleKeys.map((key) => caches.delete(key)))
        await self.clients.claim()
        if (staleKeys.length > 0) {
          await notifyClientsNewBuild()
        }
      })
  )
})

// Caching strategies:
// - Never intercept /api/* or cross-origin requests
// - Cache-First for content-hashed /_nuxt/* chunks (never cache 404/errors)
// - Stale-While-Revalidate for the SPA App Shell ('/') -> <50ms instant open with background update
// - Stale-While-Revalidate for manifest & icons
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  // 1. Immutable Vite/Nuxt hashed chunks: Cache-First
  if (isImmutableChunkPath(url.pathname)) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached

        const response = await fetch(request)
        if (response && response.ok && response.type === 'basic') {
          cache
            .put(request, response.clone())
            .then(() => trimAssetCache(cache))
            .catch(() => {})
        }
        return response
      })
    )
    return
  }

  // 2. HTML Navigations: Instant App Shell (Stale-While-Revalidate + auto-notify on new deploy)
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cachedShell = await cache.match(APP_SHELL_URL)
        const cachedShellForCompare = cachedShell ? cachedShell.clone() : null
        const networkPromise = revalidateAppShell(cache, cachedShellForCompare)

        if (cachedShell) {
          event.waitUntil(networkPromise)
          return cachedShell
        }

        const fresh = await networkPromise
        if (fresh) return fresh
        return Response.error()
      })
    )
    return
  }

  // 3. Static shell icons & manifest: Stale-While-Revalidate
  if (isStaticShellAsset(url.pathname)) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone()).catch(() => {})
            }
            return response
          })
          .catch(() => null)

        if (cached) {
          event.waitUntil(networkPromise)
          return cached
        }

        const fresh = await networkPromise
        return fresh || Response.error()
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
