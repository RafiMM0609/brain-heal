import { getHeader, getRequestURL, readRawBody } from 'h3'
import { getUserRedisKey } from '~/server/utils/auth'
import { REDIS_KEYS, redisDel, redisGet } from '~/server/utils/redis'
import {
  getStoredPushSubscriptions,
  sendWebPush,
  verifyQStashSignature,
  type QStashDispatchBody
} from '~/server/utils/pushScheduler'
import type { FocusSession } from '~/types/focus'

export default defineEventHandler(async (event) => {
  const rawBody = (await readRawBody(event, 'utf8')) || ''
  const signature = getHeader(event, 'upstash-signature')
  const expectedUrl = getRequestURL(event).toString()

  if (!verifyQStashSignature({ signature, rawBody, expectedUrl })) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid QStash signature.' })
  }

  let body: QStashDispatchBody
  try {
    body = JSON.parse(rawBody) as QStashDispatchBody
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON body.' })
  }

  if (!body?.userId || !body?.payload || typeof body.targetEndTimestamp !== 'number') {
    throw createError({ statusCode: 400, statusMessage: 'Incomplete dispatch payload.' })
  }

  // Only deliver if the user's focus session is still running with the matching target timestamp.
  const sessionKey = getUserRedisKey(body.userId, REDIS_KEYS.FOCUS_SESSION)
  const { data: session } = await redisGet<FocusSession>(sessionKey)
  if (
    !session ||
    !session.isRunning ||
    !session.targetEndTimestamp ||
    Math.abs(session.targetEndTimestamp - body.targetEndTimestamp) > 2000
  ) {
    return { delivered: 0, skipped: true }
  }

  if (body.sessionId) {
    await redisDel(`neuralflow:push_qstash:${String(body.sessionId).replace(/[^A-Za-z0-9_:-]/g, '')}`)
  }

  const subs = await getStoredPushSubscriptions(body.userId)
  let delivered = 0
  for (const sub of subs) {
    const ok = await sendWebPush(sub, body.payload, body.userId)
    if (ok) delivered += 1
  }

  return { delivered, total: subs.length }
})
