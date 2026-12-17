const CHUNK_RELOAD_GUARD_KEY = 'neuralflow_chunk_reload_at'
const BUILD_RELOAD_GUARD_KEY = 'neuralflow_build_reload_at'
const SW_UPDATE_COOLDOWN_MS = 5 * 60 * 1000

function guardedReload(storageKey: string, cooldownMs = 20_000) {
  try {
    const lastReload = Number(sessionStorage.getItem(storageKey) || '0')
    if (Date.now() - lastReload < cooldownMs) return
    sessionStorage.setItem(storageKey, String(Date.now()))
  } catch {
    // Ignore sessionStorage errors in restricted contexts.
  }
  window.location.reload()
}

export default defineNuxtPlugin(() => {
  if (!import.meta.client) return

  // 1. Self-heal if a lazy-loaded Vite chunk 404s right after a new deploy
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    guardedReload(CHUNK_RELOAD_GUARD_KEY, 15_000)
  })

  // 2. Register Service Worker for every visitor (not only push subscribers)
  // so the instant App Shell cache works out of the box after first visit.
  if (!('serviceWorker' in navigator)) return

  // Auto-apply new deploys detected by SW SWR revalidation without needing a manual 2nd refresh
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type !== 'NEURALFLOW_NEW_BUILD') return
    // Don't interrupt active typing inside an input/textarea
    const activeTag = document.activeElement?.tagName
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return
    guardedReload(BUILD_RELOAD_GUARD_KEY, 20_000)
  })

  let lastUpdateCheck = Date.now()
  let swRegistration: ServiceWorkerRegistration | null = null

  const registerSw = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        swRegistration = reg
        reg.update().catch(() => {})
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

  // Silently check for SW updates when returning to the PWA after 5+ minutes
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !swRegistration) return
    const now = Date.now()
    if (now - lastUpdateCheck < SW_UPDATE_COOLDOWN_MS) return
    lastUpdateCheck = now
    swRegistration.update().catch(() => {})
  })
})
