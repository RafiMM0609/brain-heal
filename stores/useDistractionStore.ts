import { defineStore } from 'pinia'
import type { DistractionItem } from '~/types/focus'
import { useTaskStore } from '~/stores/useTaskStore'

const DISTRACTIONS_CACHE_KEY = 'neuralflow_distractions_cache_v1'

export const useDistractionStore = defineStore('distractions', () => {
  const { apiFetch } = useApi()
  const distractions = ref<DistractionItem[]>([])
  const isLoading = ref(false)

  function readCachedDistractions(): DistractionItem[] | null {
    if (!import.meta.client) return null
    try {
      const raw = localStorage.getItem(DISTRACTIONS_CACHE_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : null
    } catch {
      return null
    }
  }

  function writeCachedDistractions(list: DistractionItem[]) {
    if (!import.meta.client) return
    try {
      localStorage.setItem(DISTRACTIONS_CACHE_KEY, JSON.stringify(list))
    } catch {
      // Ignore storage errors.
    }
  }

  async function fetchDistractions() {
    try {
      isLoading.value = distractions.value.length === 0
      const res = await apiFetch<{ distractions: DistractionItem[] }>('/api/distractions')
      if (res && Array.isArray(res.distractions)) {
        distractions.value = res.distractions
        writeCachedDistractions(res.distractions)
      }
    } catch (err) {
      console.error('[DistractionStore] Failed to fetch distractions:', err)
    } finally {
      isLoading.value = false
    }
  }

  async function addDistraction(content: string) {
    const trimmed = content.trim()
    if (!trimmed) return null

    const item: DistractionItem = {
      id: `distraction-${Date.now()}`,
      content: trimmed,
      createdAt: new Date().toISOString(),
      convertedToTask: false
    }

    distractions.value.unshift(item)
    writeCachedDistractions(distractions.value)

    try {
      const res = await apiFetch<{ distraction: DistractionItem; distractions: DistractionItem[] }>('/api/distractions', {
        method: 'POST',
        body: { content: trimmed }
      })
      if (res && res.distractions) {
        distractions.value = res.distractions
        writeCachedDistractions(res.distractions)
      }
      return res?.distraction || item
    } catch (err) {
      console.error('[DistractionStore] Failed to add distraction:', err)
      return item
    }
  }

  async function convertToTask(id: string) {
    const item = distractions.value.find(d => d.id === id)
    if (!item || item.convertedToTask) return

    // Optimistic update: flip UI immediately (0ms delay) and sync in parallel
    item.convertedToTask = true
    writeCachedDistractions(distractions.value)

    const taskStore = useTaskStore()
    await Promise.allSettled([
      taskStore.addTask(item.content, 'inbox'),
      apiFetch(`/api/distractions/${id}`, {
        method: 'PATCH',
        body: { convertedToTask: true }
      }).catch((err) => {
        console.error(`[DistractionStore] Failed to convert distraction ${id}:`, err)
      })
    ])
  }

  async function clearAllDistractions() {
    distractions.value = []
    writeCachedDistractions([])
    try {
      await apiFetch('/api/distractions', { method: 'DELETE' })
    } catch (err) {
      console.error('[DistractionStore] Failed to clear distractions:', err)
    }
  }

  async function deleteDistraction(id: string) {
    distractions.value = distractions.value.filter(d => d.id !== id)
    writeCachedDistractions(distractions.value)
    try {
      await apiFetch(`/api/distractions/${id}`, { method: 'DELETE' })
    } catch (err) {
      console.error('[DistractionStore] Failed to delete distraction:', err)
    }
  }

  function hydrateFromBootstrap(list: DistractionItem[]) {
    distractions.value = list
    writeCachedDistractions(list)
    isLoading.value = false
  }

  if (import.meta.client) {
    const path = window.location.pathname
    if (path !== '/login' && path !== '/register') {
      const cached = readCachedDistractions()
      if (cached && cached.length > 0) {
        distractions.value = cached
      }
    }
  }

  return {
    distractions,
    isLoading,
    fetchDistractions,
    hydrateFromBootstrap,
    addDistraction,
    convertToTask,
    clearAllDistractions,
    deleteDistraction
  }
})
