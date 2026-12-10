import { ref } from 'vue'

export interface QueuedMutation {
  id: string
  method: 'POST' | 'PATCH' | 'DELETE'
  url: string
  body?: Record<string, unknown>
  createdAt: number
}

const QUEUE_STORAGE_KEY = 'neuralflow_offline_queue_v1'

const queue = ref<QueuedMutation[]>([])
const isFlushing = ref(false)
let initialized = false
let onlineListenerAttached = false
let registeredFlushCallback: (() => Promise<void>) | null = null

function readQueue(): QueuedMutation[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeQueue(items: QueuedMutation[]) {
  if (typeof window === 'undefined') return
  try {
    if (items.length === 0) {
      localStorage.removeItem(QUEUE_STORAGE_KEY)
    } else {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore storage quota/private mode errors.
  }
}

function hydrateQueue() {
  if (initialized) return
  initialized = true
  queue.value = readQueue()
}

export function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true
  }
  if (!err || typeof err !== 'object') return false
  const e = err as { statusCode?: number; status?: number; response?: { status?: number }; name?: string; message?: string }
  // If the server returned an explicit HTTP status (e.g. 400/401/403/404/500), it's not offline.
  const status = e.statusCode ?? e.status ?? e.response?.status
  if (typeof status === 'number' && status >= 400) {
    return false
  }
  const msg = (e.message || '').toLowerCase()
  return (
    e.name === 'FetchError'
    || e.name === 'TypeError'
    || msg.includes('failed to fetch')
    || msg.includes('network')
    || msg.includes('offline')
    || msg.includes('load failed')
  )
}

export function useOfflineQueue() {
  hydrateQueue()

  function enqueue(mutation: Omit<QueuedMutation, 'id' | 'createdAt'>) {
    const entry: QueuedMutation = {
      ...mutation,
      id: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now()
    }
    queue.value = [...queue.value, entry]
    writeQueue(queue.value)
    return entry
  }

  function clearQueue() {
    queue.value = []
    writeQueue([])
  }

  async function flush(
    executor: (mutation: QueuedMutation) => Promise<unknown>,
    onDrained?: () => Promise<void> | void
  ): Promise<{ synced: number; remaining: number }> {
    if (isFlushing.value || queue.value.length === 0) {
      return { synced: 0, remaining: queue.value.length }
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { synced: 0, remaining: queue.value.length }
    }

    isFlushing.value = true
    let synced = 0
    try {
      while (queue.value.length > 0) {
        const next = queue.value[0]
        try {
          await executor(next)
          queue.value = queue.value.slice(1)
          writeQueue(queue.value)
          synced += 1
        } catch (err) {
          if (isNetworkOfflineError(err)) {
            // Still offline: stop flushing and keep remaining mutations intact.
            break
          }
          // Permanent 4xx/5xx server error: drop this item so it cannot block later mutations.
          queue.value = queue.value.slice(1)
          writeQueue(queue.value)
        }
      }

      if (synced > 0 && onDrained) {
        await onDrained()
      }
    } finally {
      isFlushing.value = false
    }

    return { synced, remaining: queue.value.length }
  }

  function bindAutoFlush(callback: () => Promise<void>) {
    registeredFlushCallback = callback
    if (typeof window !== 'undefined' && !onlineListenerAttached) {
      onlineListenerAttached = true
      window.addEventListener('online', () => {
        registeredFlushCallback?.().catch(() => {})
      })
    }
  }

  return {
    queue,
    isFlushing,
    enqueue,
    flush,
    clearQueue,
    bindAutoFlush
  }
}
