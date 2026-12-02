import { requireSession } from '~/server/utils/auth'
import { getStoredPushSubscriptions, isQStashConfigured } from '~/server/utils/pushScheduler'
import { isVapidConfigured } from '~/server/utils/vapid'

export default defineEventHandler(async (event) => {
  const { user } = await requireSession(event)
  const subs = await getStoredPushSubscriptions(user.id)

  return {
    subscriptionCount: subs.length,
    vapidConfigured: isVapidConfigured(),
    qstashConfigured: isQStashConfigured()
  }
})
