import { ref } from 'vue'

interface WakeLockSentinelLike {
  released: boolean
  release: () => Promise<void>
  addEventListener?: (type: 'release', listener: () => void) => void
}

type NavigatorWithDeviceApis = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>
  }
  setAppBadge?: (contents?: number) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

const isWakeLockActive = ref(false)
let wakeLockSentinel: WakeLockSentinelLike | null = null
let shouldHoldWakeLock = false
let visibilityListenerAttached = false

function getNav(): NavigatorWithDeviceApis | null {
  return typeof navigator !== 'undefined' ? (navigator as NavigatorWithDeviceApis) : null
}

async function requestWakeLockInternal(): Promise<boolean> {
  const nav = getNav()
  if (!nav?.wakeLock || typeof nav.wakeLock.request !== 'function') {
    return false
  }
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
    return false
  }
  if (wakeLockSentinel && !wakeLockSentinel.released) {
    isWakeLockActive.value = true
    return true
  }

  try {
    const sentinel = await nav.wakeLock.request('screen')
    wakeLockSentinel = sentinel
    isWakeLockActive.value = true
    sentinel.addEventListener?.('release', () => {
      if (wakeLockSentinel === sentinel) {
        wakeLockSentinel = null
        isWakeLockActive.value = false
      }
    })
    return true
  } catch {
    isWakeLockActive.value = false
    return false
  }
}

function handleVisibilityForWakeLock() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible' && shouldHoldWakeLock) {
    requestWakeLockInternal().catch(() => {
      // Ignore wake lock failures on battery saver / restricted contexts.
    })
  }
}

export function useDeviceIntegrations() {
  if (typeof document !== 'undefined' && !visibilityListenerAttached) {
    visibilityListenerAttached = true
    document.addEventListener('visibilitychange', handleVisibilityForWakeLock)
  }

  async function acquireWakeLock(): Promise<boolean> {
    shouldHoldWakeLock = true
    return await requestWakeLockInternal()
  }

  async function releaseWakeLock(): Promise<void> {
    shouldHoldWakeLock = false
    const sentinel = wakeLockSentinel
    wakeLockSentinel = null
    isWakeLockActive.value = false
    if (sentinel && !sentinel.released) {
      try {
        await sentinel.release()
      } catch {
        // Already released by OS.
      }
    }
  }

  async function syncAppBadge(count: number): Promise<boolean> {
    const nav = getNav()
    if (!nav) return false
    const safeCount = Math.max(0, Math.floor(count))

    try {
      if (safeCount > 0 && typeof nav.setAppBadge === 'function') {
        await nav.setAppBadge(safeCount)
        return true
      }
      if (safeCount === 0 && typeof nav.clearAppBadge === 'function') {
        await nav.clearAppBadge()
        return true
      }
      if (safeCount === 0 && typeof nav.setAppBadge === 'function') {
        await nav.setAppBadge(0)
        return true
      }
    } catch {
      // Badging API is only active for installed PWAs on iOS 16.4+.
    }
    return false
  }

  function canNativeShare(): boolean {
    const nav = getNav()
    return Boolean(nav && typeof nav.share === 'function')
  }

  async function shareNative(data: { title?: string; text?: string; url?: string }): Promise<'shared' | 'cancelled' | 'unsupported'> {
    const nav = getNav()
    if (!nav || typeof nav.share !== 'function') {
      return 'unsupported'
    }
    try {
      await nav.share(data)
      return 'shared'
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled'
      }
      return 'unsupported'
    }
  }

  return {
    isWakeLockActive,
    acquireWakeLock,
    releaseWakeLock,
    syncAppBadge,
    canNativeShare,
    shareNative
  }
}
