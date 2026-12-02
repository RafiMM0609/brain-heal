import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  generateAmbientSamples,
  encodeWavBuffer,
  useAmbientAudio
} from '~/composables/useAmbientAudio'

describe('useAmbientAudio', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('generates bounded non-zero samples for brown, rain, and drone presets', () => {
    for (const preset of ['brown', 'rain', 'drone'] as const) {
      const samples = generateAmbientSamples(preset, 8000, 1)
      expect(samples.length).toBe(8000)

      let maxAbs = 0
      for (let i = 0; i < samples.length; i++) {
        const abs = Math.abs(samples[i])
        if (abs > maxAbs) maxAbs = abs
      }
      expect(maxAbs).toBeGreaterThan(0.01)
      expect(maxAbs).toBeLessThanOrEqual(0.95)
    }
  })

  it('encodes mono 16-bit PCM WAV buffer with valid RIFF/WAVE header', () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1])
    const buffer = encodeWavBuffer(samples, 22050)
    const view = new DataView(buffer)

    expect(buffer.byteLength).toBe(44 + samples.length * 2)
    const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3))
    const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11))
    expect(riff).toBe('RIFF')
    expect(wave).toBe('WAVE')
    expect(view.getUint16(22, true)).toBe(1) // mono
    expect(view.getUint32(24, true)).toBe(22050) // sample rate
    expect(view.getUint16(34, true)).toBe(16) // 16-bit
  })

  it('updates Media Session metadata, position state, and action handlers', () => {
    const handlers = new Map<string, () => void>()
    const setActionHandler = vi.fn((action: string, cb: (() => void) | null) => {
      if (cb) handlers.set(action, cb)
    })
    const setPositionState = vi.fn()
    const mediaSessionMock = {
      metadata: null as unknown,
      playbackState: 'none',
      setActionHandler,
      setPositionState
    }

    vi.stubGlobal('MediaMetadata', class {
      title: string
      artist: string
      album: string
      artwork: unknown[]
      constructor(init: { title: string; artist: string; album: string; artwork: unknown[] }) {
        this.title = init.title
        this.artist = init.artist
        this.album = init.album
        this.artwork = init.artwork
      }
    })
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: mediaSessionMock
    })

    const onPlay = vi.fn()
    const onPause = vi.fn()
    const { configureMediaSession } = useAmbientAudio()

    configureMediaSession(
      {
        title: 'Write Proposal',
        artist: 'Deep work',
        durationSeconds: 1500,
        elapsedSeconds: 300
      },
      { onPlay, onPause }
    )

    expect((mediaSessionMock.metadata as { title: string }).title).toBe('Write Proposal')
    expect(setPositionState).toHaveBeenCalledWith({
      duration: 1500,
      playbackRate: 1,
      position: 300
    })
    expect(setActionHandler).toHaveBeenCalledWith('play', expect.any(Function))
    expect(setActionHandler).toHaveBeenCalledWith('pause', expect.any(Function))

    handlers.get('pause')?.()
    expect(onPause).toHaveBeenCalledTimes(1)
  })
})
