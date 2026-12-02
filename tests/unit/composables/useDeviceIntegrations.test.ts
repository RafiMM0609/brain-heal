import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useDeviceIntegrations } from '~/composables/useDeviceIntegrations'

describe('composables/useDeviceIntegrations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(async () => {
    const { releaseWakeLock } = useDeviceIntegrations()
    await releaseWakeLock()
    vi.unstubAllGlobals()
  })

  it('acquires and releases Screen Wake Lock cleanly', async () => {
    const releaseMock = vi.fn().mockResolvedValue(undefined)
    const requestMock = vi.fn().mockResolvedValue({
      released: false,
      release: releaseMock,
      addEventListener: vi.fn()
    })

    vi.stubGlobal('navigator', {
      wakeLock: { request: requestMock }
    })

    const { acquireWakeLock, releaseWakeLock, isWakeLockActive } = useDeviceIntegrations()

    const acquired = await acquireWakeLock()
    expect(acquired).toBe(true)
    expect(requestMock).toHaveBeenCalledWith('screen')
    expect(isWakeLockActive.value).toBe(true)

    await releaseWakeLock()
    expect(releaseMock).toHaveBeenCalledTimes(1)
    expect(isWakeLockActive.value).toBe(false)
  })

  it('sets and clears PWA Home Screen app badge count', async () => {
    const setAppBadge = vi.fn().mockResolvedValue(undefined)
    const clearAppBadge = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { setAppBadge, clearAppBadge })

    const { syncAppBadge } = useDeviceIntegrations()

    expect(await syncAppBadge(3)).toBe(true)
    expect(setAppBadge).toHaveBeenCalledWith(3)

    expect(await syncAppBadge(0)).toBe(true)
    expect(clearAppBadge).toHaveBeenCalledTimes(1)
  })

  it('invokes native Web Share API and handles cancellation', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share: shareMock })

    const { canNativeShare, shareNative } = useDeviceIntegrations()
    expect(canNativeShare()).toBe(true)

    const result = await shareNative({ title: 'NeuralFlow Task', text: 'Ship feature' })
    expect(result).toBe('shared')
    expect(shareMock).toHaveBeenCalledWith({ title: 'NeuralFlow Task', text: 'Ship feature' })

    const abortErr = new Error('User cancelled')
    abortErr.name = 'AbortError'
    shareMock.mockRejectedValueOnce(abortErr)

    expect(await shareNative({ text: 'Ship feature' })).toBe('cancelled')
  })
})
