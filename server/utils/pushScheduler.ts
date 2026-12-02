import crypto from 'node:crypto'
import webPush from 'web-push'
import { getVapidKeys } from './vapid'
import { redisDel, redisGet, redisSet } from './redis'

export interface PushNotificationPayload {
  title: string
  body: string
  icon?: string
  badge?: string
  url?: string
  tag?: string
}

interface PushTimerEntry {
  timeoutId: NodeJS.Timeout
  targetEndTimestamp: number
  subscriptions: webPush.PushSubscription[]
  payload: PushNotificationPayload
}

export interface QStashDispatchBody {
  userId: string
  sessionId: string
  targetEndTimestamp: number
  payload: PushNotificationPayload
}

const scheduledPushTimers = new Map<string, PushTimerEntry>()

const MAX_SUBS_PER_USER = 5
const MAX_ENDPOINT_LENGTH = 2048

/**
 * Audit H2: only genuine browser push services may be targeted.
 */
const ALLOWED_PUSH_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'notify.windows.com',
  'push.apple.com',
  'web.push.apple.com'
]

export function isAllowedPushEndpoint(endpoint: unknown): boolean {
  if (typeof endpoint !== 'string' || endpoint.length === 0 || endpoint.length > MAX_ENDPOINT_LENGTH) {
    return false
  }
  let parsed: URL
  try {
    parsed = new URL(endpoint)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:') return false
  const host = parsed.hostname.toLowerCase()
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host === 'localhost' || host.endsWith('.local')) {
    return false
  }
  return ALLOWED_PUSH_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
}

export function isQStashConfigured(): boolean {
  return Boolean(process.env.QSTASH_TOKEN)
}

function pushSubsKey(userId: string): string {
  return `neuralflow:push_subscriptions:${String(userId).replace(/[^A-Za-z0-9_-]/g, '')}`
}

function qstashMsgKey(sessionId: string): string {
  return `neuralflow:push_qstash:${String(sessionId).replace(/[^A-Za-z0-9_:-]/g, '')}`
}

export async function storePushSubscription(
  userId: string,
  subscription: webPush.PushSubscription
): Promise<void> {
  if (!isAllowedPushEndpoint(subscription?.endpoint)) return

  const key = pushSubsKey(userId)
  const { data: existing } = await redisGet<webPush.PushSubscription[]>(key)
  const subscriptions = Array.isArray(existing) ? existing : []

  const filtered = subscriptions.filter((sub) => sub.endpoint !== subscription.endpoint)
  filtered.push({
    endpoint: subscription.endpoint,
    keys: subscription.keys
  })

  await redisSet(key, filtered.slice(-MAX_SUBS_PER_USER))
}

export async function removePushSubscription(userId: string, endpoint: string): Promise<void> {
  const key = pushSubsKey(userId)
  const { data: existing } = await redisGet<webPush.PushSubscription[]>(key)
  if (!Array.isArray(existing) || existing.length === 0) return

  const filtered = existing.filter((sub) => sub.endpoint !== endpoint)
  if (filtered.length !== existing.length) {
    await redisSet(key, filtered)
  }
}

export async function getStoredPushSubscriptions(userId: string): Promise<webPush.PushSubscription[]> {
  const { data: existing } = await redisGet<webPush.PushSubscription[]>(pushSubsKey(userId))
  return Array.isArray(existing) ? existing : []
}

function getQStashBaseUrl(): string {
  const configured = (process.env.QSTASH_URL || '').trim().replace(/\/$/, '')
  return configured || 'https://qstash.upstash.io'
}

async function cancelQStashMessage(sessionId: string): Promise<boolean> {
  const token = process.env.QSTASH_TOKEN
  const key = qstashMsgKey(sessionId)
  const { data: messageId } = await redisGet<string>(key)
  if (!messageId) return false

  await redisDel(key)
  if (!token) return false

  try {
    const res = await fetch(`${getQStashBaseUrl()}/v2/messages/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    })
    return res.ok
  } catch {
    return false
  }
}

export async function cancelPushTimer(sessionId: string): Promise<boolean> {
  let cancelled = false
  const existing = scheduledPushTimers.get(sessionId)
  if (existing) {
    clearTimeout(existing.timeoutId)
    scheduledPushTimers.delete(sessionId)
    cancelled = true
  }
  const qstashCancelled = await cancelQStashMessage(sessionId)
  return cancelled || qstashCancelled
}

export async function sendWebPush(
  subscription: webPush.PushSubscription,
  payload: PushNotificationPayload | string,
  userId?: string
): Promise<boolean> {
  try {
    if (!isAllowedPushEndpoint(subscription?.endpoint)) return false
    getVapidKeys()
    const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload)
    await webPush.sendNotification(subscription, payloadStr)
    return true
  } catch (err: unknown) {
    const statusCode = (err as { statusCode?: number })?.statusCode
    // Prune expired / unsubscribed tokens (common on APNs & FCM).
    if (userId && (statusCode === 404 || statusCode === 410) && subscription?.endpoint) {
      await removePushSubscription(userId, subscription.endpoint)
    }
    return false
  }
}

function isPublicHttpsOrigin(originUrl?: string): originUrl is string {
  if (!originUrl) return false
  try {
    const parsed = new URL(originUrl)
    const host = parsed.hostname.toLowerCase()
    return parsed.protocol === 'https:' && host !== 'localhost' && host !== '127.0.0.1'
  } catch {
    return false
  }
}

async function scheduleViaQStash(
  sessionId: string,
  targetEndTimestamp: number,
  payload: PushNotificationPayload,
  userId: string,
  originUrl: string
): Promise<boolean> {
  const token = process.env.QSTASH_TOKEN
  if (!token) return false

  const delaySeconds = Math.max(1, Math.ceil((targetEndTimestamp - Date.now()) / 1000))
  const dispatchUrl = `${originUrl.replace(/\/$/, '')}/api/push/dispatch`
  const body: QStashDispatchBody = { userId, sessionId, targetEndTimestamp, payload }

  try {
    const res = await fetch(`${getQStashBaseUrl()}/v2/publish/${dispatchUrl}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Upstash-Delay': `${delaySeconds}s`,
        'Upstash-Retries': '2'
      },
      body: JSON.stringify(body)
    })

    if (!res.ok) {
      console.warn('[QStash] Failed to schedule push message:', res.status)
      return false
    }

    const result = (await res.json().catch(() => null)) as { messageId?: string } | null
    if (result?.messageId) {
      await redisSet(qstashMsgKey(sessionId), result.messageId, delaySeconds + 300)
    }
    return true
  } catch (err) {
    console.warn('[QStash] Error scheduling push message:', err)
    return false
  }
}

export async function schedulePushTimer(
  sessionId: string,
  targetEndTimestamp: number,
  payload: PushNotificationPayload,
  userId: string,
  subscription?: webPush.PushSubscription,
  originUrl?: string
): Promise<void> {
  await cancelPushTimer(sessionId)

  const delayMs = targetEndTimestamp - Date.now()

  let subsToNotify: webPush.PushSubscription[] = []
  if (subscription && isAllowedPushEndpoint(subscription.endpoint)) {
    subsToNotify = [subscription]
  } else {
    subsToNotify = await getStoredPushSubscriptions(userId)
  }

  if (subsToNotify.length === 0) return

  const triggerPush = async () => {
    scheduledPushTimers.delete(sessionId)
    for (const sub of subsToNotify) {
      await sendWebPush(sub, payload, userId)
    }
  }

  if (delayMs <= 0) {
    await triggerPush()
    return
  }

  // On Vercel / production HTTPS with QSTASH_TOKEN, schedule a durable delayed webhook
  // because serverless functions terminate in-memory setTimeout timers after response.
  const effectiveOrigin = originUrl || process.env.APP_URL
  if (isQStashConfigured() && isPublicHttpsOrigin(effectiveOrigin)) {
    const scheduled = await scheduleViaQStash(sessionId, targetEndTimestamp, payload, userId, effectiveOrigin)
    if (scheduled) return
  }

  const timeoutId = setTimeout(triggerPush, delayMs)
  scheduledPushTimers.set(sessionId, {
    timeoutId,
    targetEndTimestamp,
    subscriptions: subsToNotify,
    payload
  })
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

/**
 * Verifies an Upstash QStash `Upstash-Signature` HS256 JWT and SHA-256 raw body hash.
 */
export function verifyQStashSignature(options: {
  signature: string | undefined | null
  rawBody: string
  expectedUrl?: string
  signingKeys?: string[]
  nowSeconds?: number
}): boolean {
  const { signature, rawBody, expectedUrl } = options
  if (!signature || typeof signature !== 'string') return false

  const keys = (options.signingKeys ?? [
    process.env.QSTASH_CURRENT_SIGNING_KEY || '',
    process.env.QSTASH_NEXT_SIGNING_KEY || ''
  ]).filter(Boolean)

  if (keys.length === 0) return false

  const parts = signature.split('.')
  if (parts.length !== 3) return false
  const [headerB64, payloadB64, sigB64] = parts

  let header: { alg?: string }
  let payload: { iss?: string; sub?: string; exp?: number; nbf?: number; body?: string }
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'))
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'))
  } catch {
    return false
  }

  if (header?.alg !== 'HS256') return false

  const signingInput = `${headerB64}.${payloadB64}`
  const signatureValid = keys.some((key) => {
    const expectedSig = crypto.createHmac('sha256', key).update(signingInput).digest('base64url')
    return constantTimeStringEqual(expectedSig, sigB64)
  })
  if (!signatureValid) return false

  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000)
  if (payload.iss !== 'Upstash') return false
  if (typeof payload.exp !== 'number' || now >= payload.exp) return false
  if (typeof payload.nbf === 'number' && now < payload.nbf) return false

  if (expectedUrl && payload.sub) {
    try {
      const subUrl = new URL(payload.sub)
      const expUrl = new URL(expectedUrl)
      if (subUrl.pathname !== expUrl.pathname) return false
    } catch {
      return false
    }
  }

  if (typeof payload.body !== 'string') return false
  const computedBodyHash = crypto.createHash('sha256').update(rawBody).digest('base64url')
  return constantTimeStringEqual(computedBodyHash, payload.body)
}
