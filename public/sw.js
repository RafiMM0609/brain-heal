// NeuralFlow Service Worker - Web Push Notifications & Background Handler

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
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
