import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useApi } from '~/composables/useApi'
import { useOfflineQueue, isNetworkOfflineError } from '~/composables/useOfflineQueue'
import { useMicroDelight } from '~/composables/useMicroDelight'
import type { TaskItem, QuadrantType } from '~/types/task'

const TASKS_CACHE_KEY = 'neuralflow_tasks_cache_v1'
const DAILY_DONE_KEY = 'neuralflow_daily_done_v1'

export const useTaskStore = defineStore('tasks', () => {
  const { apiFetch } = useApi()
  const offlineQueue = useOfflineQueue()
  const tasks = ref<TaskItem[]>([])
  const todayCompletedCount = ref<number>(0)

  const isLoading = ref(false)

  function getLocalDateKey(): string {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  }

  function hydrateTodayDoneCount() {
    if (!import.meta.client) return
    try {
      const raw = localStorage.getItem(DAILY_DONE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as { date?: string; count?: number }
      if (parsed.date === getLocalDateKey()) {
        todayCompletedCount.value = Math.max(0, Number(parsed.count) || 0)
      }
    } catch {
      // Ignore malformed storage.
    }
  }

  function updateTodayDoneCount(delta: number) {
    todayCompletedCount.value = Math.max(0, todayCompletedCount.value + delta)
    useMicroDelight().recordActivity({ doneDelta: delta })
    if (!import.meta.client) return
    try {
      localStorage.setItem(DAILY_DONE_KEY, JSON.stringify({
        date: getLocalDateKey(),
        count: todayCompletedCount.value
      }))
    } catch {
      // Ignore storage errors.
    }
  }

  function readCachedTasks(): TaskItem[] | null {
    if (!import.meta.client) return null
    try {
      const raw = localStorage.getItem(TASKS_CACHE_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : null
    } catch {
      return null
    }
  }

  function writeCachedTasks(list: TaskItem[]) {
    if (!import.meta.client) return
    try {
      localStorage.setItem(TASKS_CACHE_KEY, JSON.stringify(list))
    } catch {
      // Ignore storage quota/private mode errors.
    }
  }

  // Getters
  const rawInbox = computed(() => tasks.value.filter(t => t.quadrant === 'inbox' && !t.completed))
  const doFirstTasks = computed(() => tasks.value.filter(t => t.quadrant === 'do-first' && !t.completed))
  const scheduleTasks = computed(() => tasks.value.filter(t => t.quadrant === 'schedule' && !t.completed))
  const delegateTasks = computed(() => tasks.value.filter(t => t.quadrant === 'delegate' && !t.completed))
  const eliminateTasks = computed(() => tasks.value.filter(t => t.quadrant === 'eliminate' && !t.completed))
  const completedTasks = computed(() => tasks.value.filter(t => t.completed))

  // Actions
  async function fetchTasks() {
    try {
      isLoading.value = tasks.value.length === 0
      const res = await apiFetch<{ tasks: TaskItem[] }>('/api/tasks')
      if (res && Array.isArray(res.tasks)) {
        tasks.value = res.tasks
        writeCachedTasks(res.tasks)
      }
    } catch (err) {
      console.error('[TaskStore] Failed to fetch tasks:', err)
    } finally {
      isLoading.value = false
    }
  }

  async function addTask(title: string, quadrant: QuadrantType = 'inbox') {
    const trimmed = title.trim()
    if (!trimmed) return null

    const tempTask: TaskItem = {
      id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title: trimmed,
      quadrant,
      createdAt: new Date().toISOString(),
      completed: false
    }

    tasks.value.unshift(tempTask)
    writeCachedTasks(tasks.value)

    try {
      const res = await apiFetch<{ task: TaskItem; tasks: TaskItem[] }>('/api/tasks', {
        method: 'POST',
        body: { title: trimmed, quadrant }
      })
      if (res && res.tasks) {
        tasks.value = res.tasks
        writeCachedTasks(res.tasks)
      }
      return res?.task || tempTask
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        offlineQueue.enqueue({ method: 'POST', url: '/api/tasks', body: { title: trimmed, quadrant } })
      } else {
        console.error('[TaskStore] Failed to create task on backend:', err)
      }
      return tempTask
    }
  }

  async function moveTask(taskId: string, targetQuadrant: QuadrantType) {
    const task = tasks.value.find(t => t.id === taskId)
    if (task) {
      task.quadrant = targetQuadrant
      writeCachedTasks(tasks.value)
    }

    try {
      await apiFetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: { quadrant: targetQuadrant }
      })
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        offlineQueue.enqueue({ method: 'PATCH', url: `/api/tasks/${taskId}`, body: { quadrant: targetQuadrant } })
      } else {
        console.error(`[TaskStore] Failed to move task ${taskId}:`, err)
      }
    }
  }

  async function toggleTaskComplete(taskId: string) {
    const task = tasks.value.find(t => t.id === taskId)
    if (task) {
      task.completed = !task.completed
      updateTodayDoneCount(task.completed ? 1 : -1)
      writeCachedTasks(tasks.value)
      try {
        await apiFetch(`/api/tasks/${taskId}`, {
          method: 'PATCH',
          body: { completed: task.completed }
        })
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          offlineQueue.enqueue({ method: 'PATCH', url: `/api/tasks/${taskId}`, body: { completed: task.completed } })
        } else {
          console.error(`[TaskStore] Failed to toggle task ${taskId}:`, err)
        }
      }
    }
  }

  /**
   * Removes a task optimistically.
   *
   * Audit F-02: deletion was permanent and irreversible, and the destructive
   * control is only 26x32px on mobile. Passing `{ undoable: true }` keeps the
   * removed task around long enough for the undo toast to restore it.
   */
  async function deleteTask(taskId: string, options: { undoable?: boolean } = {}) {
    const index = tasks.value.findIndex(t => t.id === taskId)
    const removed = index !== -1 ? tasks.value[index] : undefined
    if (index !== -1) {
      tasks.value.splice(index, 1)
      writeCachedTasks(tasks.value)
    }

    try {
      await apiFetch(`/api/tasks/${taskId}`, {
        method: 'DELETE'
      })
    } catch (err) {
      if (isNetworkOfflineError(err)) {
        offlineQueue.enqueue({ method: 'DELETE', url: `/api/tasks/${taskId}` })
        return { success: true, task: removed, undoable: !!options.undoable }
      }
      console.error(`[TaskStore] Failed to delete task ${taskId}:`, err)
      // Put the task back so the UI does not lie about the server state.
      if (removed && !tasks.value.some(t => t.id === removed.id)) {
        tasks.value.splice(index, 0, removed)
        writeCachedTasks(tasks.value)
      }
      return { success: false, task: removed }
    }

    return { success: true, task: removed, undoable: !!options.undoable }
  }

  /** Restores a previously deleted task (undo toast action). */
  async function restoreTask(task: TaskItem) {
    if (tasks.value.some(t => t.id === task.id)) return
    tasks.value.push(task)
    try {
      const res = await apiFetch<{ tasks: TaskItem[] }>('/api/tasks', {
        method: 'POST',
        body: { title: task.title, quadrant: task.quadrant }
      })
      if (res && Array.isArray(res.tasks)) {
        tasks.value = res.tasks
      }
    } catch (err) {
      console.error('[TaskStore] Failed to restore task:', err)
    }
  }

  async function clearAllTasks() {
    try {
      const res = await apiFetch<{ success: boolean; tasks: TaskItem[] }>('/api/tasks', { method: 'DELETE' })
      // Trust the server list rather than assuming the delete worked.
      tasks.value = Array.isArray(res?.tasks) ? res.tasks : []
      writeCachedTasks(tasks.value)
    } catch (err) {
      console.error('[TaskStore] Failed to clear tasks:', err)
    }
  }

  async function resetDefaultTasks() {
    try {
      const res = await apiFetch<{ tasks: TaskItem[] }>('/api/tasks?reset=true', { method: 'DELETE' })
      if (res && Array.isArray(res.tasks)) {
        tasks.value = res.tasks
      }
    } catch (err) {
      console.error('[TaskStore] Failed to reset tasks:', err)
    }
  }

  function hydrateFromBootstrap(list: TaskItem[]) {
    tasks.value = list
    writeCachedTasks(list)
    isLoading.value = false
  }

  async function flushOfflineQueue() {
    await offlineQueue.flush(
      (mut) => apiFetch(mut.url, { method: mut.method, body: mut.body }),
      async () => {
        await fetchTasks()
      }
    )
  }

  // Hydrate cached tasks at 0ms (Stale-While-Revalidate); fresh server data
  // arrives in a single call via /api/bootstrap from plugins/auth.client.ts.
  if (import.meta.client) {
    offlineQueue.bindAutoFlush(flushOfflineQueue)
    hydrateTodayDoneCount()
    const path = window.location.pathname
    if (path !== '/login' && path !== '/register') {
      const cached = readCachedTasks()
      if (cached && cached.length > 0) {
        tasks.value = cached
      }
    }
  }

  return {
    tasks,
    isLoading,
    rawInbox,
    doFirstTasks,
    scheduleTasks,
    delegateTasks,
    eliminateTasks,
    completedTasks,
    todayCompletedCount,
    fetchTasks,
    hydrateFromBootstrap,
    flushOfflineQueue,
    addTask,
    moveTask,
    toggleTaskComplete,
    deleteTask,
    restoreTask,
    clearAllTasks,
    resetDefaultTasks
  }
})
