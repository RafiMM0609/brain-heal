import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  STUDY_RANKS,
  getRankForXp,
  computeComboMultiplier,
  resetStudyProgressionState,
  useStudyProgression
} from '~/composables/useStudyProgression'
import { formatLocalDateKey, useMicroDelight } from '~/composables/useMicroDelight'

describe('useStudyProgression', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 18, 9, 0, 0))
    localStorage.clear()
    resetStudyProgressionState()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.querySelectorAll('[data-floating-xp="true"]').forEach(el => el.remove())
  })

  it('defines 8 study ranks and computes rank progress accurately', () => {
    expect(STUDY_RANKS).toHaveLength(8)
    expect(STUDY_RANKS[0]).toEqual({ level: 1, title: 'Spark Seeker', minXp: 0, accent: 'copper' })
    expect(STUDY_RANKS[7]).toEqual({ level: 8, title: 'Apex Scholar', minXp: 2700, accent: 'aurora' })

    const r0 = getRankForXp(0)
    expect(r0.rank.level).toBe(1)
    expect(r0.nextRank?.level).toBe(2)
    expect(r0.progressPercent).toBe(0)
    expect(r0.xpToNext).toBe(100)

    const r50 = getRankForXp(50)
    expect(r50.rank.level).toBe(1)
    expect(r50.progressPercent).toBe(50)
    expect(r50.xpToNext).toBe(50)

    const r500 = getRankForXp(500)
    expect(r500.rank.level).toBe(4)
    expect(r500.rank.title).toBe('Flow Architect')
    expect(r500.rank.accent).toBe('amber')
    expect(r500.nextRank?.level).toBe(5)
    expect(r500.xpToNext).toBe(350)

    const rMax = getRankForXp(4000)
    expect(rMax.rank.level).toBe(8)
    expect(rMax.nextRank).toBeNull()
    expect(rMax.progressPercent).toBe(100)
    expect(rMax.xpToNext).toBe(0)

    expect(getRankForXp(-20).rank.level).toBe(1)
    expect(getRankForXp(Number.NaN).rank.level).toBe(1)
  })

  it('computes combo multipliers accurately', () => {
    expect(computeComboMultiplier(0)).toBe(1)
    expect(computeComboMultiplier(1)).toBe(1)
    expect(computeComboMultiplier(2)).toBe(1.25)
    expect(computeComboMultiplier(3)).toBe(1.5)
    expect(computeComboMultiplier(4)).toBe(2)
    expect(computeComboMultiplier(9)).toBe(2)
  })

  it('tracks combo across actions within 45 minutes and resets after timeout', () => {
    const rpg = useStudyProgression()

    const first = rpg.awardTaskXp()
    expect(first.comboCount).toBe(1)
    expect(first.multiplier).toBe(1)
    expect(first.gainedXp).toBe(15)

    vi.advanceTimersByTime(10 * 60 * 1000)
    const second = rpg.awardTaskXp()
    expect(second.comboCount).toBe(2)
    expect(second.multiplier).toBe(1.25)
    expect(second.gainedXp).toBe(19)

    vi.advanceTimersByTime(15 * 60 * 1000)
    const third = rpg.awardTaskXp()
    expect(third.comboCount).toBe(3)
    expect(third.multiplier).toBe(1.5)
    expect(third.gainedXp).toBe(23)

    // After >45 minutes without action, combo resets on next completion
    vi.advanceTimersByTime(46 * 60 * 1000)
    expect(rpg.comboCount.value).toBe(0)
    expect(rpg.comboMultiplier.value).toBe(1)

    const resetAction = rpg.awardTaskXp()
    expect(resetAction.comboCount).toBe(1)
    expect(resetAction.multiplier).toBe(1)
  })

  it('auto-tracks daily quests and allows one-time claiming', () => {
    const rpg = useStudyProgression()

    // Cannot claim incomplete quest
    expect(rpg.claimQuest('q-session').gainedXp).toBe(0)
    expect(rpg.completedQuestsCount.value).toBe(0)

    // Complete 1 session (45 min) -> completes q-session AND q-minutes
    rpg.awardSessionXp(45)
    const qSession = rpg.dailyQuests.value.find(q => q.id === 'q-session')
    const qMinutes = rpg.dailyQuests.value.find(q => q.id === 'q-minutes')
    const qTasks = rpg.dailyQuests.value.find(q => q.id === 'q-tasks')
    expect(qSession?.completed).toBe(true)
    expect(qSession?.canClaim).toBe(true)
    expect(qMinutes?.completed).toBe(true)
    expect(qTasks?.completed).toBe(false)
    expect(rpg.completedQuestsCount.value).toBe(2)

    const xpBeforeClaim = rpg.totalXp.value
    const claimRes = rpg.claimQuest('q-session')
    expect(claimRes.gainedXp).toBe(30)
    expect(rpg.totalXp.value).toBe(xpBeforeClaim + 30)

    // Double claim returns 0
    expect(rpg.claimQuest('q-session').gainedXp).toBe(0)

    // Complete 3 tasks -> completes q-tasks
    rpg.awardTaskXp()
    rpg.awardTaskXp()
    rpg.awardTaskXp()
    expect(rpg.completedQuestsCount.value).toBe(3)
    expect(rpg.claimQuest('q-tasks').gainedXp).toBe(40)
    expect(rpg.claimQuest('q-minutes').gainedXp).toBe(50)
  })

  it('triggers level up event and allows dismissing it', () => {
    const rpg = useStudyProgression()
    expect(rpg.level.value).toBe(1)
    expect(rpg.lastLevelUp.value).toBeNull()

    // 2 sessions of 25m + combo pushes over 100 XP (Lv 2 Focus Apprentice)
    rpg.awardSessionXp(25) // 38 XP
    const second = rpg.awardSessionXp(50) // 75 * 1.25 = 94 XP -> 132 XP total
    expect(second.leveledUp).toBe(true)
    expect(second.newLevel).toBe(2)
    expect(second.newRankTitle).toBe('Focus Apprentice')
    expect(rpg.level.value).toBe(2)
    expect(rpg.rankTitle.value).toBe('Focus Apprentice')
    expect(rpg.lastLevelUp.value?.level).toBe(2)
    expect(rpg.lastLevelUp.value?.title).toBe('Focus Apprentice')

    rpg.dismissLevelUp()
    expect(rpg.lastLevelUp.value).toBeNull()
  })

  it('awards +10 recharge XP only once per local day and resets next day', () => {
    const rpg = useStudyProgression()

    const first = rpg.awardRechargeXp()
    expect(first.gainedXp).toBe(10)
    expect(rpg.todayXp.value).toBe(10)

    // Second attempt same day is idempotent
    const second = rpg.awardRechargeXp()
    expect(second.gainedXp).toBe(0)
    expect(rpg.todayXp.value).toBe(10)

    // Next local day resets daily counters and allows claiming again
    vi.setSystemTime(new Date(2026, 11, 19, 8, 30, 0))
    const nextDay = rpg.awardRechargeXp()
    expect(nextDay.gainedXp).toBe(10)
    expect(rpg.todayXp.value).toBe(10)
    expect(rpg.totalXp.value).toBe(20)
  })

  it('unlocks all 5 study badges based on progression and streak', () => {
    const delight = useMicroDelight()
    const rpg = useStudyProgression()

    expect(rpg.unlockedBadgesCount.value).toBe(0)

    // 1. first-spark + 2. combo-3 (3 rapid completions)
    rpg.awardTaskXp()
    expect(rpg.badges.value.find(b => b.id === 'first-spark')?.unlocked).toBe(true)

    rpg.awardTaskXp()
    rpg.awardTaskXp()
    expect(rpg.badges.value.find(b => b.id === 'combo-3')?.unlocked).toBe(true)

    // 3. recall-pro
    const recall = rpg.awardRecallXp()
    expect(recall.gainedXp).toBe(15)
    expect(rpg.badges.value.find(b => b.id === 'recall-pro')?.unlocked).toBe(true)

    // 4. deep-hour (60+ minutes focus in a day)
    rpg.awardSessionXp(60)
    expect(rpg.badges.value.find(b => b.id === 'deep-hour')?.unlocked).toBe(true)

    // 5. streak-3 (reads useMicroDelight().currentStreak)
    const now = new Date(2026, 11, 18)
    const dayKey = (offset: number) =>
      formatLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset))
    delight.activityLog.value = {
      [dayKey(0)]: { done: 1, minutes: 25 },
      [dayKey(1)]: { done: 1, minutes: 25 },
      [dayKey(2)]: { done: 1, minutes: 25 }
    }
    expect(rpg.badges.value.find(b => b.id === 'streak-3')?.unlocked).toBe(true)
    expect(rpg.unlockedBadgesCount.value).toBe(5)
  })

  it('persists petCount and totalXp in localStorage and rehydrates cleanly', () => {
    const rpg = useStudyProgression()
    expect(rpg.recordPet()).toBe(1)
    expect(rpg.recordPet()).toBe(2)
    rpg.awardRecallXp()

    const raw = localStorage.getItem('neuralflow_study_rpg_v1')
    expect(raw).toBeTruthy()

    // Simulate page reload
    resetStudyProgressionState()
    const rehydrated = useStudyProgression()
    expect(rehydrated.petCount.value).toBe(2)
    expect(rehydrated.totalXp.value).toBe(15)
    expect(rehydrated.todayXp.value).toBe(15)
  })
})
