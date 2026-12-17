import { ref, computed } from 'vue'

export interface DailyActivityRecord {
  done: number
  minutes: number
}

export interface ActivityDayCell {
  dateKey: string
  dayLabel: string
  done: number
  minutes: number
  level: 0 | 1 | 2 | 3
  isToday: boolean
}

export type BreathCuePhase = 'inhale' | 'hold' | 'exhale'

export interface FloatingXpOptions {
  x?: number
  y?: number
  label?: string
}

const SOUND_FX_KEY = 'neuralflow_sound_fx_v1'
const ACTIVITY_LOG_KEY = 'neuralflow_activity_log_v1'
const DAY_LABELS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const

const soundFxEnabled = ref(true)
const activityLog = ref<Record<string, DailyActivityRecord>>({})
let initialized = false
let sharedAudioCtx: AudioContext | null = null

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function hydrateState() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  try {
    const savedSound = localStorage.getItem(SOUND_FX_KEY)
    if (savedSound === '0') soundFxEnabled.value = false
    else if (savedSound === '1') soundFxEnabled.value = true

    const rawLog = localStorage.getItem(ACTIVITY_LOG_KEY)
    if (rawLog) {
      const parsed = JSON.parse(rawLog) as Record<string, DailyActivityRecord>
      if (parsed && typeof parsed === 'object') {
        activityLog.value = parsed
      }
    }
  } catch {
    // Ignore storage access errors in private browsing.
  }
}

function persistActivityLog() {
  if (typeof window === 'undefined') return
  try {
    // Keep only the most recent 45 days so storage stays tiny
    const entries = Object.entries(activityLog.value)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 45)
    localStorage.setItem(ACTIVITY_LOG_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    // Ignore storage quota errors.
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx()
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

function playTone(
  freq: number,
  endFreq: number,
  durationSec: number,
  gainPeak: number,
  delaySec = 0,
  attackSec = 0.012
) {
  if (!soundFxEnabled.value) return
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime + delaySec
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec)
    }

    const safeAttack = Math.min(attackSec, durationSec * 0.45)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(gainPeak, now + safeAttack)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + durationSec + 0.02)
  } catch {
    // Ignore audio context failures when blocked.
  }
}

/**
 * Computes a 0..3 heatmap intensity level for a day's activity.
 * Exported for unit testing.
 */
export function computeActivityLevel(rec?: DailyActivityRecord): 0 | 1 | 2 | 3 {
  if (!rec) return 0
  const score = (rec.done || 0) * 15 + (rec.minutes || 0)
  if (score <= 0) return 0
  if (score < 25) return 1
  if (score < 60) return 2
  return 3
}

/**
 * Computes consecutive active days streak ending today (or yesterday if today not yet logged).
 * Exported for unit testing.
 */
export function computeStreak(log: Record<string, DailyActivityRecord>, now = new Date()): number {
  const isActive = (key: string) => {
    const entry = log[key]
    return Boolean(entry && ((entry.done || 0) > 0 || (entry.minutes || 0) > 0))
  }

  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const todayKey = formatLocalDateKey(cursor)
  if (!isActive(todayKey)) {
    cursor.setDate(cursor.getDate() - 1)
    if (!isActive(formatLocalDateKey(cursor))) return 0
  }

  let streak = 0
  while (streak < 365 && isActive(formatLocalDateKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function useMicroDelight() {
  hydrateState()

  function toggleSoundFx() {
    soundFxEnabled.value = !soundFxEnabled.value
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(SOUND_FX_KEY, soundFxEnabled.value ? '1' : '0')
      } catch {
        // Ignore storage errors.
      }
    }
    if (soundFxEnabled.value) {
      playAddSound()
    }
  }

  function playCompleteSound() {
    // Crisp, gentle two-note copper bell chime (E5 -> B5)
    playTone(659.25, 659.25, 0.11, 0.06, 0)
    playTone(987.77, 1046.5, 0.16, 0.055, 0.075)
  }

  function playAddSound() {
    // Subtle tactile tick
    playTone(480, 560, 0.05, 0.035, 0)
  }

  function playToggleTimerSound(starting: boolean) {
    if (starting) {
      playTone(440, 620, 0.07, 0.045, 0)
    } else {
      playTone(520, 360, 0.07, 0.04, 0)
    }
  }

  function playComboSound(comboCount: number) {
    const clamped = Math.max(1, Math.min(6, Math.floor(Number.isFinite(comboCount) ? comboCount : 1)))
    const pitchScale = Math.pow(2, ((clamped - 1) * 1.5) / 12)
    playTone(587.33 * pitchScale, 587.33 * pitchScale, 0.1, 0.055, 0)
    playTone(880 * pitchScale, 932.33 * pitchScale, 0.16, 0.055, 0.07)
    if (clamped >= 3) {
      playTone(1174.66 * pitchScale, 1174.66 * pitchScale, 0.15, 0.04, 0.135)
    }
  }

  function playLevelUpSound() {
    // Celebratory warm arpeggio (C5 -> E5 -> G5 -> C6)
    playTone(523.25, 523.25, 0.12, 0.055, 0)
    playTone(659.25, 659.25, 0.12, 0.055, 0.085)
    playTone(783.99, 783.99, 0.13, 0.058, 0.17)
    playTone(1046.5, 1046.5, 0.28, 0.065, 0.255)
  }

  function playPetPurrSound() {
    // Soft warm purr hum followed by a tiny playful upward chirp
    playTone(260, 310, 0.08, 0.032, 0, 0.018)
    playTone(620, 780, 0.09, 0.038, 0.065, 0.015)
  }

  function playBreathCue(phase: BreathCuePhase) {
    if (phase === 'inhale') {
      playTone(220, 293.66, 0.45, 0.024, 0, 0.09)
    } else if (phase === 'hold') {
      playTone(293.66, 293.66, 0.35, 0.018, 0, 0.08)
    } else {
      playTone(293.66, 196, 0.5, 0.022, 0, 0.09)
    }
  }

  function spawnFloatingXp(xp: number, options?: FloatingXpOptions) {
    if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const text = options?.label ?? (xp > 0 ? `+${Math.round(xp)} XP` : '')
    if (!text) return

    const cx = options?.x ?? window.innerWidth * 0.5
    const cy = options?.y ?? window.innerHeight * 0.36
    const isAurora = xp >= 30
    const pill = document.createElement('span')
    pill.setAttribute('aria-hidden', 'true')
    pill.dataset.floatingXp = 'true'
    pill.textContent = text
    pill.style.cssText = [
      'position:fixed',
      `left:${cx}px`,
      `top:${cy}px`,
      'transform:translate(-50%, -50%)',
      'padding:4px 10px',
      'border-radius:999px',
      'font-size:12px',
      'font-weight:700',
      'letter-spacing:0.02em',
      'line-height:1.2',
      'white-space:nowrap',
      'background:rgba(25,20,16,0.94)',
      `border:1px solid ${isAurora ? 'rgba(0,255,157,0.55)' : 'rgba(212,165,116,0.6)'}`,
      `color:${isAurora ? '#00ff9d' : '#d4a574'}`,
      'box-shadow:0 6px 20px rgba(0,0,0,0.45)',
      'pointer-events:none',
      'z-index:9999'
    ].join(';')
    document.body.appendChild(pill)

    if (typeof pill.animate === 'function') {
      const anim = pill.animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.92)', opacity: 0 },
          { transform: 'translate(-50%, -62%) scale(1)', opacity: 1, offset: 0.18 },
          { transform: 'translate(-50%, calc(-50% - 36px)) scale(0.96)', opacity: 0 }
        ],
        { duration: 750, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      )
      anim.onfinish = () => pill.remove()
    } else {
      setTimeout(() => pill.remove(), 750)
    }
  }

  function spawnParticleBurst(origin?: { x: number; y: number }) {
    if (typeof window === 'undefined' || typeof document === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const cx = origin?.x ?? window.innerWidth * 0.5
    const cy = origin?.y ?? window.innerHeight * 0.42
    const colors = ['#d4a574', '#ff9a5a', '#00ff9d', '#f5e9d0']
    const count = 8

    for (let i = 0; i < count; i++) {
      const dot = document.createElement('span')
      dot.setAttribute('aria-hidden', 'true')
      dot.style.cssText = [
        'position:fixed',
        `left:${cx}px`,
        `top:${cy}px`,
        'width:6px',
        'height:6px',
        'border-radius:999px',
        `background:${colors[i % colors.length]}`,
        'pointer-events:none',
        'z-index:9999'
      ].join(';')
      document.body.appendChild(dot)

      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35
      const distance = 28 + Math.random() * 26
      const dx = Math.cos(angle) * distance
      const dy = Math.sin(angle) * distance - 10

      if (typeof dot.animate === 'function') {
        const anim = dot.animate(
          [
            { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
            { transform: `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) scale(0.2)`, opacity: 0 }
          ],
          { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        )
        anim.onfinish = () => dot.remove()
      } else {
        setTimeout(() => dot.remove(), 420)
      }
    }
  }

  function recordActivity(delta: { doneDelta?: number; minutesDelta?: number }) {
    const key = formatLocalDateKey(new Date())
    const prev = activityLog.value[key] || { done: 0, minutes: 0 }
    const next: DailyActivityRecord = {
      done: Math.max(0, (prev.done || 0) + (delta.doneDelta || 0)),
      minutes: Math.max(0, (prev.minutes || 0) + (delta.minutesDelta || 0))
    }
    activityLog.value = { ...activityLog.value, [key]: next }
    persistActivityLog()
  }

  const last7Days = computed<ActivityDayCell[]>(() => {
    const today = new Date()
    const cells: ActivityDayCell[] = []
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset)
      const dateKey = formatLocalDateKey(d)
      const rec = activityLog.value[dateKey]
      cells.push({
        dateKey,
        dayLabel: DAY_LABELS_ID[d.getDay()],
        done: rec?.done || 0,
        minutes: rec?.minutes || 0,
        level: computeActivityLevel(rec),
        isToday: offset === 0
      })
    }
    return cells
  })

  const currentStreak = computed(() => computeStreak(activityLog.value))

  return {
    soundFxEnabled,
    activityLog,
    last7Days,
    currentStreak,
    toggleSoundFx,
    playCompleteSound,
    playAddSound,
    playToggleTimerSound,
    playComboSound,
    playLevelUpSound,
    playPetPurrSound,
    playBreathCue,
    spawnParticleBurst,
    spawnFloatingXp,
    recordActivity
  }
}
