import { ref } from 'vue'

export type AmbientPreset = 'off' | 'brown' | 'rain' | 'drone'

export interface AmbientPresetOption {
  id: AmbientPreset
  label: string
  icon: string
}

export const AMBIENT_PRESETS: readonly AmbientPresetOption[] = [
  { id: 'off', label: 'Off', icon: 'material-symbols:volume-off' },
  { id: 'brown', label: 'Brown', icon: 'material-symbols:graphic-eq' },
  { id: 'rain', label: 'Rain', icon: 'material-symbols:rainy' },
  { id: 'drone', label: 'Drone', icon: 'material-symbols:waves' }
] as const

export interface MediaSessionMetadataInput {
  title: string
  artist: string
  album?: string
  durationSeconds?: number
  elapsedSeconds?: number
}

export interface MediaSessionHandlers {
  onPlay?: () => void
  onPause?: () => void
  onStop?: () => void
}

const PRESET_STORAGE_KEY = 'neuralflow_ambient_preset'
const VOLUME_STORAGE_KEY = 'neuralflow_ambient_volume'
const ACTIVE_PRESETS: Exclude<AmbientPreset, 'off'>[] = ['brown', 'rain', 'drone']

const SAMPLE_RATE = 22050
const LOOP_SECONDS = 6

// Shared singleton state so ambient audio survives route transitions cleanly
const selectedPreset = ref<AmbientPreset>('off')
const isPlaying = ref(false)
const volume = ref(0.45)

let initializedStorage = false
let audioEl: HTMLAudioElement | null = null
const blobUrlCache = new Map<Exclude<AmbientPreset, 'off'>, string>()
let activeHandlers: MediaSessionHandlers = {}
let lastMetadata: MediaSessionMetadataInput = {
  title: 'Focus Session',
  artist: 'NeuralFlow Ambient'
}

function hydratePreferences() {
  if (initializedStorage || typeof window === 'undefined') return
  initializedStorage = true
  try {
    const savedPreset = localStorage.getItem(PRESET_STORAGE_KEY)
    if (savedPreset === 'off' || savedPreset === 'brown' || savedPreset === 'rain' || savedPreset === 'drone') {
      selectedPreset.value = savedPreset
    }
    const savedVol = localStorage.getItem(VOLUME_STORAGE_KEY)
    if (savedVol !== null) {
      const parsed = Number.parseFloat(savedVol)
      if (Number.isFinite(parsed)) {
        volume.value = Math.min(1, Math.max(0.05, parsed))
      }
    }
  } catch {
    // Ignore storage access errors in private browsing modes.
  }
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i))
  }
}

/**
 * Generates seamless mono Float32 samples for the requested ambient preset.
 * Exported for unit testing.
 */
export function generateAmbientSamples(
  preset: Exclude<AmbientPreset, 'off'>,
  sampleRate = SAMPLE_RATE,
  durationSeconds = LOOP_SECONDS
): Float32Array {
  const totalSamples = Math.max(1, Math.floor(sampleRate * durationSeconds))
  const samples = new Float32Array(totalSamples)

  if (preset === 'brown') {
    let lastOut = 0
    for (let i = 0; i < totalSamples; i++) {
      const white = Math.random() * 2 - 1
      lastOut = (lastOut + 0.02 * white) / 1.02
      samples[i] = Math.max(-0.9, Math.min(0.9, lastOut * 2.8))
    }
  } else if (preset === 'rain') {
    // Paul Kellet pink noise filter with gentle amplitude swell for light rain
    let b0 = 0
    let b1 = 0
    let b2 = 0
    let b3 = 0
    let b4 = 0
    let b5 = 0
    let b6 = 0
    for (let i = 0; i < totalSamples; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.96900 * b2 + white * 0.1538520
      b3 = 0.86650 * b3 + white * 0.3104856
      b4 = 0.55000 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.0168980
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.16
      b6 = white * 0.115926
      // Smooth 2-cycle modulation across the loop so it wraps cleanly
      const swell = 0.85 + 0.15 * Math.sin((2 * Math.PI * 2 * i) / totalSamples)
      samples[i] = Math.max(-0.9, Math.min(0.9, pink * swell))
    }
  } else {
    // Warm focus drone: integer-cycle harmonic triad (A2 / E3 / B3) for click-free looping
    const f1 = Math.round(110 * durationSeconds) / durationSeconds
    const f2 = Math.round(165 * durationSeconds) / durationSeconds
    const f3 = Math.round(247 * durationSeconds) / durationSeconds
    const lfoFreq = 1 / durationSeconds
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate
      const lfo = 0.85 + 0.15 * Math.sin(2 * Math.PI * lfoFreq * t)
      const val =
        0.42 * Math.sin(2 * Math.PI * f1 * t)
        + 0.28 * Math.sin(2 * Math.PI * f2 * t)
        + 0.14 * Math.sin(2 * Math.PI * f3 * t)
      samples[i] = Math.max(-0.9, Math.min(0.9, val * 0.48 * lfo))
    }
  }

  // Apply short crossfade at loop boundaries for noise presets so looping is seamless
  if (preset !== 'drone') {
    const fadeSamples = Math.min(Math.floor(sampleRate * 0.35), Math.floor(totalSamples / 4))
    for (let i = 0; i < fadeSamples; i++) {
      const ratio = i / fadeSamples
      const tailIdx = totalSamples - fadeSamples + i
      samples[tailIdx] = samples[tailIdx] * (1 - ratio) + samples[i] * ratio
    }
  }

  return samples
}

/**
 * Encodes mono Float32 samples into a standard 16-bit PCM WAV ArrayBuffer.
 * Exported for unit testing.
 */
export function encodeWavBuffer(samples: Float32Array, sampleRate = SAMPLE_RATE): ArrayBuffer {
  const bytesPerSample = 2
  const dataSize = samples.length * bytesPerSample
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(view, 8, 'WAVE')
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // PCM format
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * bytesPerSample, true)
  view.setUint16(32, bytesPerSample, true)
  view.setUint16(34, 16, true) // 16-bit
  writeString(view, 36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true)
    offset += 2
  }

  return buffer
}

function getPresetBlobUrl(preset: Exclude<AmbientPreset, 'off'>): string {
  const cached = blobUrlCache.get(preset)
  if (cached) return cached

  const samples = generateAmbientSamples(preset)
  const wavBuffer = encodeWavBuffer(samples)
  const blob = new Blob([wavBuffer], { type: 'audio/wav' })
  const url = URL.createObjectURL(blob)
  blobUrlCache.set(preset, url)
  return url
}

function getOrCreateAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null
  if (!audioEl) {
    audioEl = new Audio()
    audioEl.loop = true
    audioEl.preload = 'auto'
    audioEl.volume = volume.value
    audioEl.addEventListener('play', () => {
      isPlaying.value = true
      syncMediaSessionPlaybackState('playing')
    })
    audioEl.addEventListener('pause', () => {
      isPlaying.value = false
      syncMediaSessionPlaybackState(selectedPreset.value === 'off' ? 'none' : 'paused')
    })
  }
  return audioEl
}

function getMediaSession(): MediaSession | null {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return null
  return navigator.mediaSession
}

function syncMediaSessionPlaybackState(state: MediaSessionPlaybackState) {
  const ms = getMediaSession()
  if (!ms) return
  try {
    ms.playbackState = state
  } catch {
    // Ignore unsupported playbackState assignments.
  }
}

function applyMediaSessionMetadata(input: MediaSessionMetadataInput) {
  lastMetadata = input
  const ms = getMediaSession()
  if (!ms) return

  const presetOption = AMBIENT_PRESETS.find((p) => p.id === selectedPreset.value)
  const artistText = presetOption && presetOption.id !== 'off'
    ? `${input.artist} · ${presetOption.label}`
    : input.artist

  try {
    if (typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: input.title || 'Focus Session',
        artist: artistText,
        album: input.album || 'NeuralFlow',
        artwork: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      })
    }
  } catch {
    // Ignore MediaMetadata errors in headless/test browsers.
  }

  if (
    typeof ms.setPositionState === 'function'
    && typeof input.durationSeconds === 'number'
    && input.durationSeconds > 0
  ) {
    const position = Math.min(input.durationSeconds, Math.max(0, input.elapsedSeconds ?? 0))
    try {
      ms.setPositionState({
        duration: input.durationSeconds,
        playbackRate: 1,
        position
      })
    } catch {
      // Ignore invalid position state errors on older Safari versions.
    }
  }
}

function registerMediaSessionActionHandlers() {
  const ms = getMediaSession()
  if (!ms || typeof ms.setActionHandler !== 'function') return

  const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, handler)
    } catch {
      // Action not supported by this browser.
    }
  }

  safeSet('play', () => {
    if (selectedPreset.value === 'off') {
      selectedPreset.value = 'brown'
    }
    play().catch(() => {})
    activeHandlers.onPlay?.()
  })

  safeSet('pause', () => {
    pause()
    activeHandlers.onPause?.()
  })

  safeSet('stop', () => {
    pause()
    activeHandlers.onStop?.()
  })

  safeSet('nexttrack', () => {
    cyclePreset(1).catch(() => {})
  })

  safeSet('previoustrack', () => {
    cyclePreset(-1).catch(() => {})
  })
}

async function play(): Promise<boolean> {
  if (selectedPreset.value === 'off') return false
  const el = getOrCreateAudioElement()
  if (!el) return false

  const targetUrl = getPresetBlobUrl(selectedPreset.value)
  if (el.src !== targetUrl) {
    el.src = targetUrl
  }
  el.volume = volume.value

  registerMediaSessionActionHandlers()
  applyMediaSessionMetadata(lastMetadata)

  try {
    await el.play()
    isPlaying.value = true
    syncMediaSessionPlaybackState('playing')
    return true
  } catch {
    // Playback blocked without user gesture; will retry on next tap.
    isPlaying.value = false
    return false
  }
}

function pause() {
  if (audioEl && !audioEl.paused) {
    audioEl.pause()
  }
  isPlaying.value = false
  syncMediaSessionPlaybackState(selectedPreset.value === 'off' ? 'none' : 'paused')
}

async function setPreset(preset: AmbientPreset, autoplay = true): Promise<void> {
  selectedPreset.value = preset
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PRESET_STORAGE_KEY, preset)
    } catch {
      // Ignore storage errors.
    }
  }

  if (preset === 'off') {
    pause()
    syncMediaSessionPlaybackState('none')
    return
  }

  applyMediaSessionMetadata(lastMetadata)
  if (autoplay) {
    await play()
  }
}

async function cyclePreset(step: 1 | -1): Promise<void> {
  const currentIdx = selectedPreset.value === 'off'
    ? -1
    : ACTIVE_PRESETS.indexOf(selectedPreset.value)
  const nextIdx = (currentIdx + step + ACTIVE_PRESETS.length) % ACTIVE_PRESETS.length
  await setPreset(ACTIVE_PRESETS[nextIdx], true)
}

function setVolume(nextVolume: number) {
  const clamped = Math.min(1, Math.max(0.05, nextVolume))
  volume.value = clamped
  if (audioEl) {
    audioEl.volume = clamped
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, clamped.toFixed(2))
    } catch {
      // Ignore storage errors.
    }
  }
}

export function useAmbientAudio() {
  hydratePreferences()

  function configureMediaSession(
    metadata: MediaSessionMetadataInput,
    handlers?: MediaSessionHandlers
  ) {
    if (handlers) {
      activeHandlers = handlers
      registerMediaSessionActionHandlers()
    }
    applyMediaSessionMetadata(metadata)
  }

  return {
    presets: AMBIENT_PRESETS,
    selectedPreset,
    isPlaying,
    volume,
    play,
    pause,
    setPreset,
    setVolume,
    configureMediaSession
  }
}
