import type webPush from 'web-push'
import { requireSession } from '~/server/utils/auth'
import {
  getStoredPushSubscriptions,
  isAllowedPushEndpoint,
  isQStashConfigured,
  sendWebPush,
  storePushSubscription
} from '~/server/utils/pushScheduler'
import { isVapidConfigured } from '~/server/utils/vapid'
import { enforceRateLimit } from '~/server/utils/rateLimit'

export default defineEventHandler(async (event) => {
  const { user } = await requireSession(event)
  await enforceRateLimit(event, 'push:test', 10, 60)

  const body: { subscription?: webPush.PushSubscription | null } =
    (await readBody<{ subscription?: webPush.PushSubscription | null }>(event).catch(() => ({}))) || {}

  if (body.subscription && isAllowedPushEndpoint(body.subscription.endpoint)) {
    await storePushSubscription(user.id, body.subscription)
  }

  const subs = await getStoredPushSubscriptions(user.id)
  let sentCount = 0

  for (const sub of subs) {
    const ok = await sendWebPush(
      sub,
      {
        title: 'NeuralFlow Push Active! 🔔',
        body: 'Notifikasi Web Push berhasil terhubung ke perangkat ini.',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        url: '/execute',
        tag: 'neuralflow-test'
      },
      user.id
    )
    if (ok) sentCount += 1
  }

  return {
    sentCount,
    totalSubscriptions: subs.length,
    vapidConfigured: isVapidConfigured(),
    qstashConfigured: isQStashConfigured()
  }
})
