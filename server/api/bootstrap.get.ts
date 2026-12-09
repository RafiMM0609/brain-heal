import { resolveSession, getUserRedisKey } from '~/server/utils/auth'
import { REDIS_KEYS, redisGet, DEFAULT_TASKS } from '~/server/utils/redis'
import { listCollection, putCollectionItem, hashLen } from '~/server/utils/store'
import type { TaskItem } from '~/types/task'
import type { FocusSession, DistractionItem } from '~/types/focus'

/**
 * Single-roundtrip boot endpoint combining:
 *  - /api/auth/me
 *  - /api/tasks
 *  - /api/focus/session
 *  - /api/distractions
 *
 * Resolves the session once and executes all tenant Redis reads in parallel,
 * eliminating 4x serverless cold starts and 401 console noise for new visitors.
 */
export default defineEventHandler(async (event) => {
  const resolved = await resolveSession(event)
  if (!resolved) {
    return {
      user: null,
      tasks: [] as TaskItem[],
      session: null as FocusSession | null,
      distractions: [] as DistractionItem[],
      redisConnected: true
    }
  }

  const { user } = resolved
  const tasksKey = getUserRedisKey(user.id, REDIS_KEYS.TASKS)
  const sessionKey = getUserRedisKey(user.id, REDIS_KEYS.FOCUS_SESSION)
  const distractionsKey = getUserRedisKey(user.id, REDIS_KEYS.DISTRACTIONS)

  const [rawTasks, sessionRes, distractions] = await Promise.all([
    listCollection<TaskItem>(tasksKey, async () => {
      const { data } = await redisGet<TaskItem[]>(tasksKey)
      return data
    }),
    redisGet<FocusSession | null>(sessionKey),
    listCollection<DistractionItem>(distractionsKey, async () => {
      const { data } = await redisGet<DistractionItem[]>(distractionsKey)
      return data
    })
  ])

  let tasks = rawTasks
  if (tasks.length === 0 && (await hashLen(tasksKey)) === 0) {
    await Promise.all(DEFAULT_TASKS.map((task) => putCollectionItem(tasksKey, task)))
    tasks = DEFAULT_TASKS
  }

  return {
    user,
    tasks,
    session: sessionRes.data || null,
    distractions,
    redisConnected: !sessionRes.isFallback
  }
})
