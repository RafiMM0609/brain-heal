import { ref, computed } from 'vue'
import { formatLocalDateKey, useMicroDelight } from './useMicroDelight'

export type RankAccent = 'copper' | 'amber' | 'aurora'

export interface StudyRank {
  level: number
  title: string
  minXp: number
  accent: RankAccent
}

export interface RankProgressInfo {
  rank: StudyRank
  nextRank: StudyRank | null
  progressPercent: number
  xpToNext: number
}

export type DailyQuestId = 'q-session' | 'q-tasks' | 'q-minutes'

export interface DailyQuest {
  id: DailyQuestId
  title: string
  progress: number
  target: number
  rewardXp: number
  completed: boolean
  claimed: boolean
  canClaim: boolean
  percent: number
}

export type StudyBadgeId = 'first-spark' | 'combo-3' | 'recall-pro' | 'streak-3' | 'deep-hour'

export interface StudyBadge {
  id: StudyBadgeId
  title: string
  description: string
  icon: string
  unlocked: boolean
}

export interface LevelUpEvent {
  level: number
  title: string
  at: number
}

export interface XpOrigin {
  x?: number
  y?: number
}

export interface XpAwardResult {
  gainedXp: number
  multiplier: number
  comboCount: number
  leveledUp: boolean
  newLevel: number
  newRankTitle: string
}

interface DailyStudyState {
  dateKey: string
  todayXp: number
  todayTasksDone: number
  todayFocusMinutes: number
  todaySessionsDone: number
  todayRecallsDone: number
  todayRechargeBonusClaimed: boolean
  claimedQuestIds: string[]
}

interface PersistedStudyProgression {
  totalXp: number
  comboCount: number
  lastActionAt: number | null
  petCount: number
  maxComboReached: number
  totalRecallsDone: number
  maxDailyFocusMinutes: number
  maxStreakReached: number
  daily: DailyStudyState
}

const STORAGE_KEY = 'neuralflow_study_rpg_v1'
const COMBO_WINDOW_MS = 45 * 60 * 1000
const BASE_TASK_XP = 15
const RECALL_XP = 15
const RECHARGE_BONUS_XP = 10

export const STUDY_RANKS: readonly StudyRank[] = [
  { level: 1, title: 'Spark Seeker', minXp: 0, accent: 'copper' },
  { level: 2, title: 'Focus Apprentice', minXp: 100, accent: 'copper' },
  { level: 3, title: 'Deep Diver', minXp: 260, accent: 'copper' },
  { level: 4, title: 'Flow Architect', minXp: 500, accent: 'amber' },
  { level: 5, title: 'Synapse Crafter', minXp: 850, accent: 'amber' },
  { level: 6, title: 'Neural Master', minXp: 1300, accent: 'aurora' },
  { level: 7, title: 'Cognitive Sage', minXp: 1900, accent: 'aurora' },
  { level: 8, title: 'Apex Scholar', minXp: 2700, accent: 'aurora' }
] as const

const DAILY_QUEST_DEFS: ReadonlyArray<{
  id: DailyQuestId
  title: string
  target: number
  rewardXp: number
}> = [
  { id: 'q-session', title: 'Selesaikan 1 sesi fokus', target: 1, rewardXp: 30 },
  { id: 'q-tasks', title: 'Tuntaskan 3 task belajar', target: 3, rewardXp: 40 },
  { id: 'q-minutes', title: 'Kumpulkan 45 menit fokus', target: 45, rewardXp: 50 }
]

export function getRankForXp(xp: number): RankProgressInfo {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0))
  let currentIndex = 0
  for (let i = STUDY_RANKS.length - 1; i >= 0; i--) {
    if (safeXp >= STUDY_RANKS[i].minXp) {
      currentIndex = i
      break
    }
  }

  const rank = STUDY_RANKS[currentIndex]
  const nextRank = STUDY_RANKS[currentIndex + 1] ?? null

  if (!nextRank) {
    return {
      rank,
      nextRank: null,
      progressPercent: 100,
      xpToNext: 0
    }
  }

  const bandSpan = nextRank.minXp - rank.minXp
  const earnedInBand = safeXp - rank.minXp
  const progressPercent = Math.min(100, Math.max(0, Math.round((earnedInBand / bandSpan) * 100)))
  const xpToNext = Math.max(0, nextRank.minXp - safeXp)

  return {
    rank,
    nextRank,
    progressPercent,
    xpToNext
  }
}

export function computeComboMultiplier(comboCount: number): number {
  const count = Math.floor(Number.isFinite(comboCount) ? comboCount : 0)
  if (count >= 4) return 2
  if (count === 3) return 1.5
  if (count === 2) return 1.25
  return 1
}

function createFreshDailyState(dateKey: string): DailyStudyState {
  return {
    dateKey,
    todayXp: 0,
    todayTasksDone: 0,
    todayFocusMinutes: 0,
    todaySessionsDone: 0,
    todayRecallsDone: 0,
    todayRechargeBonusClaimed: false,
    claimedQuestIds: []
  }
}

function createInitialState(now = new Date()): PersistedStudyProgression {
  return {
    totalXp: 0,
    comboCount: 0,
    lastActionAt: null,
    petCount: 0,
    maxComboReached: 0,
    totalRecallsDone: 0,
    maxDailyFocusMinutes: 0,
    maxStreakReached: 0,
    daily: createFreshDailyState(formatLocalDateKey(now))
  }
}

const state = ref<PersistedStudyProgression>(createInitialState())
const lastLevelUp = ref<LevelUpEvent | null>(null)
let initialized = false

function persistState() {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.value))
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function sanitizeNumber(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : fallback
}

function ensureTodayState(now = new Date()) {
  const todayKey = formatLocalDateKey(now)
  let changed = false

  if (state.value.daily.dateKey !== todayKey) {
    state.value = {
      ...state.value,
      daily: createFreshDailyState(todayKey)
    }
    changed = true
  }

  if (
    state.value.lastActionAt !== null
    && now.getTime() - state.value.lastActionAt > COMBO_WINDOW_MS
    && state.value.comboCount !== 0
  ) {
    state.value = {
      ...state.value,
      comboCount: 0
    }
    changed = true
  }

  if (changed) {
    persistState()
  }
}

function hydrateState() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  const todayKey = formatLocalDateKey(new Date())
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedStudyProgression>
      if (parsed && typeof parsed === 'object') {
        const parsedDaily = parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : undefined
        const dailyMatchesToday = parsedDaily?.dateKey === todayKey
        const daily: DailyStudyState = dailyMatchesToday
          ? {
              dateKey: todayKey,
              todayXp: sanitizeNumber(parsedDaily.todayXp),
              todayTasksDone: sanitizeNumber(parsedDaily.todayTasksDone),
              todayFocusMinutes: sanitizeNumber(parsedDaily.todayFocusMinutes),
              todaySessionsDone: sanitizeNumber(parsedDaily.todaySessionsDone),
              todayRecallsDone: sanitizeNumber(parsedDaily.todayRecallsDone),
              todayRechargeBonusClaimed: Boolean(parsedDaily.todayRechargeBonusClaimed),
              claimedQuestIds: Array.isArray(parsedDaily.claimedQuestIds)
                ? parsedDaily.claimedQuestIds.filter((id): id is string => typeof id === 'string')
                : []
            }
          : createFreshDailyState(todayKey)

        const lastActionAt =
          typeof parsed.lastActionAt === 'number' && Number.isFinite(parsed.lastActionAt)
            ? parsed.lastActionAt
            : null
        const rawCombo = sanitizeNumber(parsed.comboCount)
        const comboExpired = lastActionAt === null || Date.now() - lastActionAt > COMBO_WINDOW_MS

        state.value = {
          totalXp: sanitizeNumber(parsed.totalXp),
          comboCount: comboExpired ? 0 : rawCombo,
          lastActionAt,
          petCount: sanitizeNumber(parsed.petCount),
          maxComboReached: sanitizeNumber(parsed.maxComboReached),
          totalRecallsDone: sanitizeNumber(parsed.totalRecallsDone),
          maxDailyFocusMinutes: sanitizeNumber(parsed.maxDailyFocusMinutes),
          maxStreakReached: sanitizeNumber(parsed.maxStreakReached),
          daily
        }
      }
    }
  } catch {
    // Ignore storage parse or access errors.
  }
}

/**
 * Resets the reactive singleton state. Primarily for isolated unit tests.
 */
export function resetStudyProgressionState() {
  initialized = false
  state.value = createInitialState()
  lastLevelUp.value = null
}

export function useStudyProgression() {
  hydrateState()
  ensureTodayState()

  const { currentStreak, playLevelUpSound, spawnFloatingXp } = useMicroDelight()

  const totalXp = computed(() => state.value.totalXp)
  const todayXp = computed(() => state.value.daily.todayXp)
  const petCount = computed(() => state.value.petCount)

  const rankInfo = computed(() => getRankForXp(state.value.totalXp))
  const level = computed(() => rankInfo.value.rank.level)
  const rankTitle = computed(() => rankInfo.value.rank.title)
  const rankAccent = computed<RankAccent>(() => rankInfo.value.rank.accent)
  const rankProgressPercent = computed(() => rankInfo.value.progressPercent)
  const xpToNextLevel = computed(() => rankInfo.value.xpToNext)

  const comboCount = computed(() => {
    if (state.value.lastActionAt === null || state.value.comboCount <= 0) return 0
    if (Date.now() - state.value.lastActionAt > COMBO_WINDOW_MS) return 0
    return state.value.comboCount
  })

  const comboMultiplier = computed(() => computeComboMultiplier(comboCount.value))

  const dailyQuests = computed<DailyQuest[]>(() => {
    const d = state.value.daily
    const progressById: Record<DailyQuestId, number> = {
      'q-session': d.todaySessionsDone,
      'q-tasks': d.todayTasksDone,
      'q-minutes': d.todayFocusMinutes
    }

    return DAILY_QUEST_DEFS.map((def) => {
      const rawProgress = progressById[def.id]
      const progress = Math.min(def.target, rawProgress)
      const completed = rawProgress >= def.target
      const claimed = d.claimedQuestIds.includes(def.id)
      const percent = Math.min(100, Math.round((progress / def.target) * 100))
      return {
        id: def.id,
        title: def.title,
        progress,
        target: def.target,
        rewardXp: def.rewardXp,
        completed,
        claimed,
        canClaim: completed && !claimed,
        percent
      }
    })
  })

  const completedQuestsCount = computed(() => dailyQuests.value.filter(q => q.completed).length)

  const badges = computed<StudyBadge[]>(() => {
    const s = state.value
    const liveStreak = currentStreak.value
    return [
      {
        id: 'first-spark',
        title: 'First Spark',
        description: 'Raih XP pertamamu',
        icon: 'material-symbols:bolt',
        unlocked: s.totalXp > 0
      },
      {
        id: 'combo-3',
        title: 'Flow Combo',
        description: 'Capai combo x1.5 / 3 beruntun',
        icon: 'material-symbols:psychology',
        unlocked: s.maxComboReached >= 3 || comboCount.value >= 3
      },
      {
        id: 'recall-pro',
        title: 'Active Recall',
        description: 'Tulis 1 refleksi belajar',
        icon: 'material-symbols:task-alt',
        unlocked: s.totalRecallsDone >= 1 || s.daily.todayRecallsDone >= 1
      },
      {
        id: 'streak-3',
        title: 'Konsisten',
        description: 'Jaga 3 hari streak',
        icon: 'material-symbols:self-improvement',
        unlocked: liveStreak >= 3 || s.maxStreakReached >= 3
      },
      {
        id: 'deep-hour',
        title: 'Deep Learner',
        description: '60+ menit fokus dalam sehari',
        icon: 'material-symbols:timer',
        unlocked: s.daily.todayFocusMinutes >= 60 || s.maxDailyFocusMinutes >= 60
      }
    ]
  })

  const unlockedBadgesCount = computed(() => badges.value.filter(b => b.unlocked).length)

  function advanceCombo(nowMs: number): { nextCombo: number; multiplier: number } {
    const withinWindow =
      state.value.lastActionAt !== null && nowMs - state.value.lastActionAt <= COMBO_WINDOW_MS
    const nextCombo = withinWindow ? state.value.comboCount + 1 : 1
    const multiplier = computeComboMultiplier(nextCombo)
    return { nextCombo, multiplier }
  }

  function applyXpGain(
    gainedXp: number,
    multiplier: number,
    effectiveCombo: number,
    origin?: XpOrigin,
    label?: string
  ): XpAwardResult {
    const prevRank = getRankForXp(state.value.totalXp).rank
    const safeGain = Math.max(0, Math.round(gainedXp))

    if (safeGain > 0) {
      const nextTotalXp = state.value.totalXp + safeGain
      const nextTodayXp = state.value.daily.todayXp + safeGain
      const liveStreak = currentStreak.value
      state.value = {
        ...state.value,
        totalXp: nextTotalXp,
        maxStreakReached: Math.max(state.value.maxStreakReached, liveStreak),
        daily: {
          ...state.value.daily,
          todayXp: nextTodayXp
        }
      }
    }

    const nextRank = getRankForXp(state.value.totalXp).rank
    const leveledUp = safeGain > 0 && nextRank.level > prevRank.level

    persistState()

    if (safeGain > 0) {
      spawnFloatingXp(safeGain, {
        x: origin?.x,
        y: origin?.y,
        label
      })
    }

    if (leveledUp) {
      lastLevelUp.value = {
        level: nextRank.level,
        title: nextRank.title,
        at: Date.now()
      }
      playLevelUpSound()
    }

    return {
      gainedXp: safeGain,
      multiplier,
      comboCount: effectiveCombo,
      leveledUp,
      newLevel: nextRank.level,
      newRankTitle: nextRank.title
    }
  }

  function awardTaskXp(origin?: XpOrigin): XpAwardResult {
    const now = new Date()
    ensureTodayState(now)
    const nowMs = now.getTime()
    const { nextCombo, multiplier } = advanceCombo(nowMs)
    const gainedXp = Math.round(BASE_TASK_XP * multiplier)

    state.value = {
      ...state.value,
      comboCount: nextCombo,
      lastActionAt: nowMs,
      maxComboReached: Math.max(state.value.maxComboReached, nextCombo),
      daily: {
        ...state.value.daily,
        todayTasksDone: state.value.daily.todayTasksDone + 1
      }
    }

    const label = multiplier > 1 ? `+${gainedXp} XP · x${multiplier}` : undefined
    return applyXpGain(gainedXp, multiplier, nextCombo, origin, label)
  }

  function awardSessionXp(minutes: number, origin?: XpOrigin): XpAwardResult {
    const now = new Date()
    ensureTodayState(now)
    const nowMs = now.getTime()
    const safeMinutes = Math.max(1, Math.round(Number.isFinite(minutes) ? minutes : 25))
    const { nextCombo, multiplier } = advanceCombo(nowMs)
    const baseXp = Math.max(15, Math.round(safeMinutes * 1.5))
    const gainedXp = Math.round(baseXp * multiplier)
    const nextTodayMinutes = state.value.daily.todayFocusMinutes + safeMinutes

    state.value = {
      ...state.value,
      comboCount: nextCombo,
      lastActionAt: nowMs,
      maxComboReached: Math.max(state.value.maxComboReached, nextCombo),
      maxDailyFocusMinutes: Math.max(state.value.maxDailyFocusMinutes, nextTodayMinutes),
      daily: {
        ...state.value.daily,
        todaySessionsDone: state.value.daily.todaySessionsDone + 1,
        todayFocusMinutes: nextTodayMinutes
      }
    }

    const label = multiplier > 1 ? `+${gainedXp} XP · x${multiplier}` : undefined
    return applyXpGain(gainedXp, multiplier, nextCombo, origin, label)
  }

  function awardRecallXp(origin?: XpOrigin): XpAwardResult {
    const now = new Date()
    ensureTodayState(now)
    state.value = {
      ...state.value,
      totalRecallsDone: state.value.totalRecallsDone + 1,
      daily: {
        ...state.value.daily,
        todayRecallsDone: state.value.daily.todayRecallsDone + 1
      }
    }
    return applyXpGain(RECALL_XP, 1, comboCount.value, origin, `+${RECALL_XP} XP Recall`)
  }

  function awardRechargeXp(origin?: XpOrigin): XpAwardResult {
    const now = new Date()
    ensureTodayState(now)
    if (state.value.daily.todayRechargeBonusClaimed) {
      const rank = getRankForXp(state.value.totalXp).rank
      return {
        gainedXp: 0,
        multiplier: 1,
        comboCount: comboCount.value,
        leveledUp: false,
        newLevel: rank.level,
        newRankTitle: rank.title
      }
    }

    state.value = {
      ...state.value,
      daily: {
        ...state.value.daily,
        todayRechargeBonusClaimed: true
      }
    }
    return applyXpGain(RECHARGE_BONUS_XP, 1, comboCount.value, origin, `+${RECHARGE_BONUS_XP} XP Recharge`)
  }

  function claimQuest(questId: string, origin?: XpOrigin): XpAwardResult {
    const now = new Date()
    ensureTodayState(now)
    const quest = dailyQuests.value.find(q => q.id === questId)
    if (!quest || !quest.canClaim) {
      const rank = getRankForXp(state.value.totalXp).rank
      return {
        gainedXp: 0,
        multiplier: 1,
        comboCount: comboCount.value,
        leveledUp: false,
        newLevel: rank.level,
        newRankTitle: rank.title
      }
    }

    state.value = {
      ...state.value,
      daily: {
        ...state.value.daily,
        claimedQuestIds: [...state.value.daily.claimedQuestIds, quest.id]
      }
    }
    return applyXpGain(quest.rewardXp, 1, comboCount.value, origin, `+${quest.rewardXp} XP Quest`)
  }

  function recordPet(): number {
    ensureTodayState()
    const nextPetCount = state.value.petCount + 1
    state.value = {
      ...state.value,
      petCount: nextPetCount
    }
    persistState()
    return nextPetCount
  }

  function dismissLevelUp() {
    lastLevelUp.value = null
  }

  return {
    totalXp,
    todayXp,
    level,
    rankTitle,
    rankAccent,
    rankProgressPercent,
    xpToNextLevel,
    comboCount,
    comboMultiplier,
    dailyQuests,
    completedQuestsCount,
    badges,
    unlockedBadgesCount,
    lastLevelUp,
    petCount,
    awardTaskXp,
    awardSessionXp,
    awardRecallXp,
    awardRechargeXp,
    claimQuest,
    recordPet,
    dismissLevelUp
  }
}
