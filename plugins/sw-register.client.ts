const CHUNK_RELOAD_GUARD_KEY = 'neuralflow_chunk_reload_at'
const SW_UPDATE_COOLDOWN_MS = 30 * 60 * 1000

export default defineNuxtPlugin(() => {
  if (!import.meta.client) return

  // 1. Self-heal if a lazy-loaded Vite chunk 404s right after a new deploy
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    try {
      const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || '0')
      if (Date.now() - lastReload < 15_000) return
      sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(Date.now()))
    } catch {
      // Ignore sessionStorage errors in restricted contexts.
    }
    window.location.reload()
  })

  // 2. Register Service Worker for every visitor (not only push subscribers)
  // so the instant App Shell cache works out of the box after first visit.
  if (!('serviceWorker' in navigator)) return

  let lastUpdateCheck = Date.now()
  let swRegistration: ServiceWorkerRegistration | null = null

  const registerSw = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        swRegistration = reg
      })
      .catch(() => {
        // Ignore SW registration failures on unsupported/private contexts.
      })
  }

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(registerSw, { timeout: 1500 })
  } else {
    setTimeout(registerSw, 800)
  }

  // Silently check for SW updates when returning to the PWA after 30+ minutes
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !swRegistration) return
    const now = Date.now()
    if (now - lastUpdateCheck < SW_UPDATE_COOLDOWN_MS) return
    lastUpdateCheck = now
    swRegistration.update().catch(() => {})
  })
})
