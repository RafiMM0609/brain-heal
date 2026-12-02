import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useAudioNotification } from '~/composables/useAudioNotification'

const mockShowToast = vi.fn()

vi.mock('~/composables/useToast', () => ({
  useToast: () => ({
    showToast: mockShowToast,
    hideToast: vi.fn(),
    toastState: { value: null }
  })
}))

describe('composables/useAudioNotification', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('exposes reactive permission state and methods', () => {
    const { isPermissionGranted, isSupported, playCompletionChime, sendNotification, requestNotificationPermission } = useAudioNotification()

    expect(typeof isPermissionGranted.value).toBe('boolean')
    expect(typeof isSupported.value).toBe('boolean')
    expect(typeof playCompletionChime).toBe('function')
    expect(typeof sendNotification).toBe('function')
    expect(typeof requestNotificationPermission).toBe('function')
  })

  it('sends an in-app toast whenever sendNotification is called', async () => {
    const { sendNotification } = useAudioNotification()

    await sendNotification('Timer Completed! 🎯', 'Time for a break')

    expect(mockShowToast).toHaveBeenCalledWith(
      'Timer Completed! 🎯 — Time for a break',
      'info',
      6000
    )
  })

  it('dispatches to ServiceWorkerRegistration.showNotification on mobile devices when available', async () => {
    const mockShowNotification = vi.fn().mockResolvedValue(undefined)
    const mockRegistration = {
      showNotification: mockShowNotification
    }

    vi.stubGlobal('Notification', {
      permission: 'granted',
      requestPermission: vi.fn().mockResolvedValue('granted')
    })

    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: vi.fn().mockResolvedValue(mockRegistration),
        register: vi.fn().mockResolvedValue(mockRegistration),
        ready: Promise.resolve(mockRegistration)
      }
    })

    const { sendNotification } = useAudioNotification()
    await sendNotification('Session Done', 'Great work on task')

    expect(mockShowNotification).toHaveBeenCalledWith('Session Done', expect.objectContaining({
      body: 'Great work on task',
      icon: '/icon-192.png'
    }))
  })

  it('falls back to window Notification constructor when ServiceWorker is unavailable', async () => {
    const mockNotificationCtor = vi.fn()

    vi.stubGlobal('Notification', Object.assign(mockNotificationCtor, {
      permission: 'granted',
      requestPermission: vi.fn().mockResolvedValue('granted')
    }))

    vi.stubGlobal('navigator', {})

    const { sendNotification } = useAudioNotification()
    await sendNotification('Fallback Test', 'Testing constructor')

    expect(mockNotificationCtor).toHaveBeenCalledWith('Fallback Test', expect.objectContaining({
      body: 'Testing constructor'
    }))
  })

  it('shows an informational toast if notifications are blocked when requesting permission', async () => {
    vi.stubGlobal('Notification', {
      permission: 'denied',
      requestPermission: vi.fn().mockResolvedValue('denied')
    })

    const { requestNotificationPermission } = useAudioNotification()
    await requestNotificationPermission()

    expect(mockShowToast).toHaveBeenCalledWith(
      expect.stringContaining('blocked'),
      'warning'
    )
  })

  it('triggers haptic vibration during chime if navigator.vibrate is supported', () => {
    const mockVibrate = vi.fn()
    vi.stubGlobal('navigator', {
      vibrate: mockVibrate
    })

    class MockAudioContext {
      currentTime = 0
      state = 'running'
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn()
        }
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn()
          },
          connect: vi.fn()
        }
      }
      destination = {}
    }
    vi.stubGlobal('AudioContext', MockAudioContext)

    const { playCompletionChime } = useAudioNotification()
    playCompletionChime()

    expect(mockVibrate).toHaveBeenCalledWith([200, 100, 200, 100, 300])
  })
})
