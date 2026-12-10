import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useOfflineQueue, isNetworkOfflineError } from '~/composables/useOfflineQueue'

describe('useOfflineQueue', () => {
  beforeEach(() => {
    localStorage.clear()
    useOfflineQueue().clearQueue()
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  })

  it('enqueues and flushes mutations in FIFO order and triggers onDrained', async () => {
    const q = useOfflineQueue()
    q.enqueue({ method: 'POST', url: '/api/tasks', body: { title: 'Offline Task', quadrant: 'do-first' } })
    q.enqueue({ method: 'PATCH', url: '/api/tasks/t1', body: { completed: true } })

    expect(q.queue.value).toHaveLength(2)

    const executed: string[] = []
    const onDrained = vi.fn()
    const result = await q.flush(async (mut) => {
      executed.push(`${mut.method} ${mut.url}`)
    }, onDrained)

    expect(result).toEqual({ synced: 2, remaining: 0 })
    expect(executed).toEqual(['POST /api/tasks', 'PATCH /api/tasks/t1'])
    expect(onDrained).toHaveBeenCalledTimes(1)
    expect(q.queue.value).toHaveLength(0)
  })

  it('stops flushing and preserves remaining mutations on network error', async () => {
    const q = useOfflineQueue()
    q.enqueue({ method: 'POST', url: '/api/tasks', body: { title: 'Task 1' } })
    q.enqueue({ method: 'POST', url: '/api/tasks', body: { title: 'Task 2' } })

    let calls = 0
    const result = await q.flush(async () => {
      calls += 1
      if (calls === 2) {
        const err = new TypeError('Failed to fetch')
        throw err
      }
    })

    expect(result).toEqual({ synced: 1, remaining: 1 })
    expect(q.queue.value).toHaveLength(1)
    expect(q.queue.value[0].body).toEqual({ title: 'Task 2' })
  })

  it('classifies HTTP 4xx/5xx server errors as non-offline errors', () => {
    expect(isNetworkOfflineError({ statusCode: 404, message: 'Not Found' })).toBe(false)
    expect(isNetworkOfflineError({ status: 500, message: 'Server Error' })).toBe(false)
    expect(isNetworkOfflineError(new TypeError('Failed to fetch'))).toBe(true)
  })
})
