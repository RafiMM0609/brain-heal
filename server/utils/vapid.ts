import webPush from 'web-push'

interface VapidKeys {
  publicKey: string
  privateKey: string
}

let cachedVapidKeys: VapidKeys | null = null

export function isVapidConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
}

/**
 * Resolves VAPID keys from configuration.
 *
 * Keys come from env in production; when absent locally, an ephemeral pair is
 * generated for dev only. APNs on iOS requires a real https:// or mailto:
 * subject (dummy example.com addresses are rejected by Apple Push).
 */
export function getVapidKeys(): VapidKeys {
  if (cachedVapidKeys) return cachedVapidKeys

  const envPublic = process.env.VAPID_PUBLIC_KEY || ''
  const envPrivate = process.env.VAPID_PRIVATE_KEY || ''
  const subject = process.env.VAPID_SUBJECT || process.env.APP_URL || 'https://heal.zeroman.my.id'

  if (envPublic && envPrivate) {
    cachedVapidKeys = { publicKey: envPublic, privateKey: envPrivate }
  } else {
    console.warn(
      '[VAPID] VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY not configured. ' +
        'Generating an ephemeral key pair -- push subscriptions will not survive a restart. ' +
        'Set both keys in production.'
    )
    const generated = webPush.generateVAPIDKeys()
    cachedVapidKeys = { publicKey: generated.publicKey, privateKey: generated.privateKey }
  }

  try {
    webPush.setVapidDetails(subject, cachedVapidKeys.publicKey, cachedVapidKeys.privateKey)
  } catch (err) {
    console.warn('[VAPID] Failed to set VAPID details:', err)
  }

  return cachedVapidKeys
}
