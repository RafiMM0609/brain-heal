import { describe, it, expect, beforeEach } from 'vitest'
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
  })
})
