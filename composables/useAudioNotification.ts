import { ref, computed } from 'vue'
import { useToast } from '~/composables/useToast'

// Shared reactive state across components
const isPermissionGranted = ref(false)
const isSupported = ref(false)
let audioCtx: AudioContext | null = null
let currentPushSubscription: PushSubscription | null = null

function updatePermissionState() {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    isSupported.value = true
    isPermissionGranted.value = Notification.permission === 'granted'
  } else {
    isSupported.value = false
    isPermissionGranted.value = false
  }
}

export function useAudioNotification() {
  if (typeof window !== 'undefined') {
    updatePermissionState()
  }

  function getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!audioCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (AudioCtx) {
        audioCtx = new AudioCtx()
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
    return audioCtx
  }

  // Play a pleasant, soothing multi-tone chime (C5 - E5 - G5 harmonic bell)
  function playCompletionChime() {
    try {
      const ctx = getAudioContext()
      if (!ctx) return

      const now = ctx.currentTime
      const tones = [523.25, 659.25, 783.99, 1046.50] // C5, E5, G5, C6 notes

      tones.forEach((freq, index) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()

        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, now + index * 0.1)

        // Soft attack & exponential decay for bell effect
        gain.gain.setValueAtTime(0.001, now + index * 0.1)
        gain.gain.exponentialRampToValueAtTime(0.2, now + index * 0.1 + 0.05)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.1 + 1.2)

        osc.connect(gain)
        gain.connect(ctx.destination)

        osc.start(now + index * 0.1)
        osc.stop(now + index * 0.1 + 1.3)
      })

      // Trigger navigator vibration for haptic feedback
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([200, 100, 200, 100, 300])
        } catch {}
      }
    } catch (e) {
      console.warn('[AudioNotification] Audio synthesis failed:', e)
    }
  }

  // Helper to convert VAPID base64 key to Uint8Array
  function urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
    const rawData = window.atob(base64)
    const outputArray = new Uint8Array(rawData.length)
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i)
    }
    return outputArray
  }

  // Register Service Worker and subscribe to Web Push Notifications
  async function setupWebPush(): Promise<PushSubscription | null> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      return null
    }

    try {
      // Register Service Worker
      const registration = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready

      // Check existing subscription
      let sub = await registration.pushManager.getSubscription()
      if (!sub) {
        // Fetch VAPID Public Key from Nitro Server
        const { publicKey } = await $fetch<{ publicKey: string }>('/api/push/vapid-key')
        if (publicKey) {
          const applicationServerKey = urlBase64ToUint8Array(publicKey)
          sub = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: applicationServerKey as unknown as BufferSource
          })
        }
      }

      if (sub) {
        currentPushSubscription = sub
        // Send subscription to server
        await $fetch('/api/push/subscribe', {
          method: 'POST',
          body: sub.toJSON()
        }).catch(() => {})
      }

      return sub
    } catch (err) {
      console.warn('[WebPush] Service Worker or Push Subscription failed:', err)
      return null
    }
  }

  // Request browser Web Notification permission & set up Web Push with mobile user feedback
  async function requestNotificationPermission() {
    const { showToast } = useToast()
    if (typeof window === 'undefined') return

    if (!('Notification' in window)) {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
      if (isIOS) {
        showToast('To enable notifications on iPhone, tap Share then "Add to Home Screen" 📲', 'info', 6500)
      } else {
        showToast('Notifications are not supported by this browser.', 'warning')
      }
      return
    }

    if (Notification.permission === 'granted') {
      isPermissionGranted.value = true
      await setupWebPush()
      showToast('Notifications are active! You will be alerted when timers end 🔔', 'info')
      return
    }

    if (Notification.permission === 'denied') {
      isPermissionGranted.value = false
      showToast('Notifications are blocked. Please enable them in your browser settings.', 'warning')
      return
    }

    try {
      const perm = await Notification.requestPermission()
      isPermissionGranted.value = perm === 'granted'
      if (perm === 'granted') {
        await setupWebPush()
        showToast('Notifications enabled! You will receive focus and break alerts 🔔', 'success')
      } else {
        showToast('Notification permission was not granted.', 'warning')
      }
    } catch (e) {
      console.warn('[AudioNotification] Notification permission error:', e)
      showToast('Could not request notification permission.', 'error')
    }
  }

  // Send desktop/PWA notification locally with Service Worker mobile support & fallback
  async function sendNotification(title: string, body: string, options?: { url?: string }) {
    if (typeof window === 'undefined') return

    // In-app toast notification for immediate foreground visual feedback
    const { showToast } = useToast()
    showToast(`${title} — ${body}`, 'info', 6000)

    if (!('Notification' in window) || Notification.permission !== 'granted') {
      return
    }

    const notificationOptions = {
      body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      data: { url: options?.url || '/execute' },
      silent: false
    }

    // 1. Mobile ServiceWorker showNotification (works on Mobile Android Chrome and iOS PWA without throwing Illegal Constructor)
    if ('serviceWorker' in navigator) {
      try {
        let registration = await navigator.serviceWorker.getRegistration()
        if (!registration) {
          registration = await navigator.serviceWorker.register('/sw.js')
        }
        if (registration && typeof registration.showNotification === 'function') {
          await registration.showNotification(title, notificationOptions)
          return
        }
      } catch (e) {
        console.warn('[AudioNotification] ServiceWorker showNotification failed, trying fallback:', e)
      }
    }

    // 2. Desktop fallback to window.Notification constructor
    try {
      new Notification(title, notificationOptions)
    } catch (e) {
      console.warn('[AudioNotification] Notification constructor failed:', e)
    }
  }

  function getPushSubscriptionJSON() {
    return currentPushSubscription ? currentPushSubscription.toJSON() : null
  }

  return {
    isPermissionGranted: computed(() => isPermissionGranted.value),
    isSupported: computed(() => isSupported.value),
    playCompletionChime,
    requestNotificationPermission,
    sendNotification,
    setupWebPush,
    getPushSubscriptionJSON
  }
}
