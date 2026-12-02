import { useTaskStore } from '~/stores/useTaskStore'
import { useFocusStore } from '~/stores/useFocusStore'
import { useDistractionStore } from '~/stores/useDistractionStore'
import { useShareStore } from '~/stores/useShareStore'

const SYNC_COOLDOWN_MS = 10_000

/**
 * Lightweight tab-resume synchronization.
 *
 * Previously this opened a persistent EventSource to `/api/sync/stream` and
 * listened to both `visibilitychange` and `focus` without throttling. On
 * Vercel serverless, SSE connections time out and loop-reconnect every 3s,
 * while firing `syncAllStores()` on every focus downloaded all base64 Media
 * Share items even when working in Prep/Execute.
 */
export function useRealtimeSync() {
  const isConnected = ref(true)
  const lastSyncTime = ref<string | null>(null)
  let lastSyncAt = 0

  function syncActiveRouteStores(force = false) {
    if (!import.meta.client) return
    const now = Date.now()
    if (!force && now - lastSyncAt < SYNC_COOLDOWN_MS) return
    lastSyncAt = now

    const path = window.location.pathname
    if (path.startsWith('/share')) {
      useShareStore().fetchItems()
    } else if (path.startsWith('/execute')) {
      useFocusStore().fetchSession()
      useDistractionStore().fetchDistractions()
    } else if (path.startsWith('/recovery')) {
      useFocusStore().fetchSession()
    } else if (path === '/') {
      useTaskStore().fetchTasks()
      useFocusStore().fetchSession()
    }

    lastSyncTime.value = new Date().toLocaleTimeString()
  }

  function syncAllStores() {
    syncActiveRouteStores(true)
  }

  if (import.meta.client) {
    onMounted(() => {
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          syncActiveRouteStores()
        }
      }

      document.addEventListener('visibilitychange', handleVisibilityChange)

      onUnmounted(() => {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      })
    })
  }

  return {
    isConnected,
    lastSyncTime,
    syncAllStores,
    connect: () => {},
    disconnect: () => {}
  }
}
