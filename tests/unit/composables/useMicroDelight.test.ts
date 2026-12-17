import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  computeActivityLevel,
  computeStreak,
  formatLocalDateKey,
  useMicroDelight
} from '~/composables/useMicroDelight'

describe('useMicroDelight', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.querySelectorAll('[data-floating-xp="true"]').forEach(el => el.remove())
  })

  it('computes 0..3 heatmap activity levels accurately', () => {
    expect(computeActivityLevel(undefined)).toBe(0)
    expect(computeActivityLevel({ done: 0, minutes: 0 })).toBe(0)
    expect(computeActivityLevel({ done: 1, minutes: 0 })).toBe(1) // 15 pts
    expect(computeActivityLevel({ done: 1, minutes: 25 })).toBe(2) // 40 pts
    expect(computeActivityLevel({ done: 2, minutes: 45 })).toBe(3) // 75 pts
  })

  it('computes consecutive daily streaks ending today or yesterday', () => {
    const now = new Date(2026, 11, 18) // Dec 18, 2026
    const day = (offset: number) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)
      return formatLocalDateKey(d)
    }

    expect(computeStreak({}, now)).toBe(0)

    const logToday = {
      [day(0)]: { done: 1, minutes: 25 },
      [day(1)]: { done: 2, minutes: 0 },
      [day(2)]: { done: 0, minutes: 15 }
    }
    expect(computeStreak(logToday, now)).toBe(3)

    // Still preserves streak from yesterday if today has no activity yet
    const logYesterdayOnly = {
      [day(1)]: { done: 1, minutes: 0 },
      [day(2)]: { done: 1, minutes: 0 }
    }
    expect(computeStreak(logYesterdayOnly, now)).toBe(2)
  })

  it('records daily activity and exposes 7 calendar cells', () => {
    const { recordActivity, last7Days, soundFxEnabled, toggleSoundFx } = useMicroDelight()
    expect(last7Days.value).toHaveLength(7)
    expect(last7Days.value[6].isToday).toBe(true)

    recordActivity({ doneDelta: 2, minutesDelta: 30 })
    expect(last7Days.value[6].done).toBeGreaterThanOrEqual(2)
    expect(last7Days.value[6].minutes).toBeGreaterThanOrEqual(30)

    const before = soundFxEnabled.value
    toggleSoundFx()
    expect(soundFxEnabled.value).toBe(!before)
    // Restore soundFxEnabled to true for subsequent tests
    if (!soundFxEnabled.value) toggleSoundFx()
  })

  it('spawns a floating XP pill with custom or default label and respects reduced motion', () => {
    const { spawnFloatingXp } = useMicroDelight()

    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false
    } as MediaQueryList)

    spawnFloatingXp(25, { x: 120, y: 200 })
    let pills = document.querySelectorAll('[data-floating-xp="true"]')
    expect(pills).toHaveLength(1)
    expect(pills[0].textContent).toBe('+25 XP')

    spawnFloatingXp(30, { label: '+30 XP · x1.5' })
    pills = document.querySelectorAll('[data-floating-xp="true"]')
    expect(pills).toHaveLength(2)
    expect(pills[1].textContent).toBe('+30 XP · x1.5')

    // Zero XP without label does not spawn a pill
    spawnFloatingXp(0)
    expect(document.querySelectorAll('[data-floating-xp="true"]')).toHaveLength(2)

    // Reduced motion prevents spawning new pills
    matchMediaSpy.mockReturnValue({ matches: true } as MediaQueryList)
    spawnFloatingXp(50)
    expect(document.querySelectorAll('[data-floating-xp="true"]')).toHaveLength(2)
  })

  it('invokes new Web Audio micro-delight cues safely and respects soundFxEnabled', () => {
    const {
      soundFxEnabled,
      playComboSound,
      playLevelUpSound,
      playPetPurrSound,
      playBreathCue
    } = useMicroDelight()

    soundFxEnabled.value = true
    expect(() => {
      playComboSound(1)
      playComboSound(3)
      playComboSound(9)
      playLevelUpSound()
      playPetPurrSound()
      playBreathCue('inhale')
      playBreathCue('hold')
      playBreathCue('exhale')
    }).not.toThrow()

    soundFxEnabled.value = false
    expect(() => {
      playComboSound(4)
      playLevelUpSound()
      playPetPurrSound()
      playBreathCue('inhale')
    }).not.toThrow()
    soundFxEnabled.value = true
  })
})
