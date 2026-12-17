<script setup lang="ts">
import { useAuthStore } from '~/stores/useAuthStore'
import { useFocusStore } from '~/stores/useFocusStore'
import { useTaskStore } from '~/stores/useTaskStore'
import { useDocumentPiP } from '~/composables/useDocumentPiP'
import { useUpstashStatus } from '~/composables/useUpstashStatus'
import { useProductTour } from '~/composables/useProductTour'
import { useAmbientAudio } from '~/composables/useAmbientAudio'
import { useMicroDelight } from '~/composables/useMicroDelight'
import { useStudyProgression } from '~/composables/useStudyProgression'
import { useToast } from '~/composables/useToast'

const authStore = useAuthStore()
const focusStore = useFocusStore()
const taskStore = useTaskStore()
const { startTour } = useProductTour()
const { showToast } = useToast()
const {
  soundFxEnabled,
  last7Days,
  currentStreak,
  toggleSoundFx,
  playComboSound,
  spawnParticleBurst
} = useMicroDelight()
const {
  totalXp,
  todayXp,
  level: studyLevel,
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
  claimQuest
} = useStudyProgression()
const {
  selectedPreset: ambientPreset,
  isPlaying: isAmbientPlaying,
  play: playAmbient,
  pause: pauseAmbient,
  setPreset: setAmbientPreset
} = useAmbientAudio()
const router = useRouter()
const route = useRoute()
const { pipWindow, isSupported, togglePiP } = useDocumentPiP()
const {
  requestNotificationPermission,
  setupWebPush,
  sendTestPush,
  isPermissionGranted
} = useAudioNotification()
const { isConnected: isRedisConnected } = useUpstashStatus()
const { isDark, toggle: toggleColorMode } = useColorMode()

const isProfileMenuOpen = ref(false)
const isTestingPush = ref(false)
const profileTriggerRef = ref<HTMLButtonElement | null>(null)
const profilePopoverRef = ref<HTMLElement | null>(null)
const profilePopoverStyle = ref<Record<string, string>>({})
const pulseTriggerRef = ref<HTMLButtonElement | null>(null)
const pulsePopoverRef = ref<HTMLElement | null>(null)
const pulsePopoverStyle = ref<Record<string, string>>({})
const pulseHubTab = ref<'pulse' | 'quests'>('pulse')

const claimableQuestsCount = computed(() =>
  dailyQuests.value.filter(q => q.canClaim).length
)

const rankAccentTextClass = computed(() => {
  if (rankAccent.value === 'aurora') return 'text-status-online'
  if (rankAccent.value === 'amber') return 'text-status-warn'
  return 'text-primary'
})

const rankAccentBarClass = computed(() => {
  if (rankAccent.value === 'aurora') return 'bg-status-online'
  if (rankAccent.value === 'amber') return 'bg-status-warn'
  return 'bg-primary'
})

function handleClaimQuest(questId: string, event?: MouseEvent) {
  const origin = event
    ? { x: event.clientX, y: event.clientY }
    : undefined
  const result = claimQuest(questId, origin)
  if (result.gainedXp <= 0) return
  playComboSound(3)
  spawnParticleBurst(origin)
  if (result.leveledUp) {
    showToast(`Level Up! Lv.${result.newLevel} ${result.newRankTitle} (+${result.gainedXp} XP)`)
  } else {
    showToast(`Quest diklaim! +${result.gainedXp} XP`)
  }
}

const isWorkSessionActive = computed(() =>
  focusStore.isRunning && (focusStore.mode === 'work' || focusStore.mode === 'quickWork')
)

const liveTodayFocusMinutes = computed(() => {
  const activeElapsedMins = isWorkSessionActive.value
    ? Math.floor(focusStore.elapsedSeconds / 60)
    : 0
  return focusStore.todayFocusMinutes + activeElapsedMins
})

// Daily progress ring:
// - While a focus session is running: mirrors the live session progress smoothly
// - While idle: 50% weight from today's focus minutes (goal 60m) + 50% from tasks done today (goal 5)
const dailyProgressRatio = computed(() => {
  if (focusStore.isRunning) {
    return Math.max(0.08, focusStore.progressPercent / 100)
  }
  const focusRatio = Math.min(1, liveTodayFocusMinutes.value / 60)
  const doneRatio = Math.min(1, taskStore.todayCompletedCount / 5)
  const combined = focusRatio * 0.5 + doneRatio * 0.5
  return Math.max(combined, (liveTodayFocusMinutes.value > 0 || taskStore.todayCompletedCount > 0) ? 0.12 : 0)
})
const RING_CIRCUMFERENCE = 56.55
const dailyRingDashoffset = computed(() =>
  Math.round((RING_CIRCUMFERENCE * (1 - dailyProgressRatio.value)) * 10) / 10
)

function onPulseBeforeToggle(event: Event) {
  const toggleEvent = event as ToggleEvent
  if (toggleEvent.newState !== 'open') return
  const trigger = pulseTriggerRef.value
  if (!trigger || typeof window === 'undefined') return
  const rect = trigger.getBoundingClientRect()
  pulsePopoverStyle.value = {
    top: `${Math.round(rect.bottom + 8)}px`,
    left: `${Math.max(12, Math.round(rect.left))}px`,
    right: 'auto',
    bottom: 'auto'
  }
}

function closePulsePopover() {
  const el = pulsePopoverRef.value as (HTMLElement & { hidePopover?: () => void }) | null
  try {
    el?.hidePopover?.()
  } catch {
    // Popover may already be closed.
  }
}

function handleToggleAmbientQuick() {
  if (isAmbientPlaying.value) {
    pauseAmbient()
  } else if (ambientPreset.value === 'off') {
    setAmbientPreset('brown', true).catch(() => {})
  } else {
    playAmbient().catch(() => {})
  }
}

interface NavItem {
  label: string
  to: string
  icon: string
}

const navItems: NavItem[] = [
  { label: 'Flow', to: '/', icon: 'material-symbols:bolt' },
  { label: 'Share', to: '/share', icon: 'material-symbols:content-paste-go' }
]

function isLinkActive(path: string): boolean {
  if (path === '/') return route.path === '/' || route.path.startsWith('/execute') || route.path.startsWith('/recovery')
  return route.path.startsWith(path)
}

function positionProfilePopover() {
  const trigger = profileTriggerRef.value
  if (!trigger || typeof window === 'undefined') return
  const rect = trigger.getBoundingClientRect()
  const rightOffset = Math.max(12, window.innerWidth - rect.right)
  profilePopoverStyle.value = {
    top: `${Math.round(rect.bottom + 8)}px`,
    right: `${Math.round(rightOffset)}px`,
    left: 'auto',
    bottom: 'auto'
  }
}

function onProfileBeforeToggle(event: Event) {
  const toggleEvent = event as ToggleEvent
  if (toggleEvent.newState === 'open') {
    positionProfilePopover()
  }
}

function onProfileToggle(event: Event) {
  const toggleEvent = event as ToggleEvent
  isProfileMenuOpen.value = toggleEvent.newState === 'open'
}

function closeProfileMenu() {
  const popoverEl = profilePopoverRef.value as (HTMLElement & { hidePopover?: () => void }) | null
  if (popoverEl && typeof popoverEl.hidePopover === 'function') {
    try {
      popoverEl.hidePopover()
    } catch {
      // Popover may already be closed
    }
  }
  isProfileMenuOpen.value = false
}

async function handleReplayTour() {
  closeProfileMenu()
  if (route.path !== '/') {
    await router.push('/')
    setTimeout(() => startTour(), 250)
  } else {
    startTour()
  }
}

function handleLogout() {
  closeProfileMenu()
  authStore.logout()
  router.push('/login')
}

async function handleTestPush() {
  if (isTestingPush.value) return
  isTestingPush.value = true
  try {
    await sendTestPush()
  } finally {
    isTestingPush.value = false
  }
}

onMounted(() => {
  if (isPermissionGranted.value) {
    const syncPush = () => {
      setupWebPush().catch(() => {})
    }
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(syncPush, { timeout: 2500 })
    } else {
      setTimeout(syncPush, 1500)
    }
  }
})
</script>

<template>
  <header
    class="bg-surface shadow-xs w-full px-3 sm:px-5 py-2 pt-safe border-b border-surface-variant"
  >
    <div class="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 md:gap-4">
      <!-- Left: Daily Pulse Pill (Mobile & Desktop) — clean, no logo clutter -->
      <div class="order-1 flex items-center gap-2 min-w-0 shrink-0">
        <button
          ref="pulseTriggerRef"
          type="button"
          popovertarget="daily-pulse-popover"
          class="inline-flex items-center gap-2 pl-2 pr-3 py-1 min-h-9 rounded-full border active:scale-[0.98] transition-all text-xs font-semibold text-on-surface"
          :class="focusStore.isRunning
            ? 'bg-primary/10 border-primary/35'
            : 'bg-surface-container-low border-surface-variant hover:border-primary/40'"
          title="Progres fokus & task hari ini"
          aria-label="Progres hari ini"
        >
          <span class="relative inline-flex items-center justify-center shrink-0">
            <svg class="w-[18px] h-[18px] -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" class="text-surface-variant" stroke-width="3" />
              <circle
                cx="12"
                cy="12"
                r="9"
                fill="none"
                stroke="currentColor"
                class="transition-all duration-500"
                :class="focusStore.isRunning ? 'text-primary' : 'text-status-online'"
                stroke-width="3"
                :stroke-dasharray="RING_CIRCUMFERENCE"
                :stroke-dashoffset="dailyRingDashoffset"
                stroke-linecap="round"
              />
            </svg>
            <span
              v-if="focusStore.isRunning"
              class="absolute w-1.5 h-1.5 rounded-full bg-primary animate-pulse"
              aria-hidden="true"
            />
          </span>
          <span v-if="focusStore.isRunning" class="font-mono font-bold text-primary">
            {{ focusStore.formattedTime }}
          </span>
          <span v-else class="font-mono font-bold">{{ liveTodayFocusMinutes }}m</span>
          <span class="text-outline" aria-hidden="true">·</span>
          <span class="text-status-online font-bold">{{ taskStore.todayCompletedCount }} done</span>
          <span
            class="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-primary/15 text-primary border border-primary/25 leading-none shrink-0"
            :title="`Lv.${studyLevel} · ${rankTitle}`"
          >
            Lv.{{ studyLevel }}
          </span>
          <span
            v-if="claimableQuestsCount > 0"
            class="w-2 h-2 rounded-full bg-status-online quest-ready-pulse shrink-0"
            :title="`${claimableQuestsCount} Daily Quest siap diklaim!`"
            aria-label="Daily quest siap diklaim"
          />
          <span
            v-if="!isRedisConnected"
            class="w-1.5 h-1.5 rounded-full bg-status-warn shrink-0"
            title="Offline (tersimpan lokal)"
          />
        </button>

        <!-- Study Hub Popover -->
        <div
          id="daily-pulse-popover"
          ref="pulsePopoverRef"
          popover="auto"
          :style="pulsePopoverStyle"
          @beforetoggle="onPulseBeforeToggle"
          class="native-popover m-0 fixed w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] bg-surface-bright rounded-2xl border border-surface-variant shadow-2xl p-3.5 text-on-surface"
        >
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Study Hub</span>
            <span
              class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
              :class="isRedisConnected ? 'bg-status-online-surface text-status-online' : 'bg-status-warn-surface text-status-warn'"
            >
              {{ isRedisConnected ? 'Synced' : 'Offline' }}
            </span>
          </div>

          <!-- Study Rank & XP Progress Header -->
          <div class="zeroman-edge mb-3 p-2.5 rounded-xl bg-surface-container-low border border-surface-variant">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span
                  class="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-extrabold bg-primary/15 border border-primary/25 shrink-0"
                  :class="rankAccentTextClass"
                >
                  Lv.{{ studyLevel }}
                </span>
                <span class="text-xs font-bold text-on-surface truncate">
                  {{ rankTitle }}
                </span>
              </div>
              <span class="text-xs font-mono font-extrabold shrink-0" :class="rankAccentTextClass">
                {{ totalXp }} XP
              </span>
            </div>

            <div
              class="mt-2 h-1.5 w-full rounded-full bg-surface-container-highest overflow-hidden"
              role="progressbar"
              :aria-valuenow="rankProgressPercent"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-label="`Progress menuju level berikutnya ${rankProgressPercent}%`"
            >
              <div
                class="xp-bar-fill h-full rounded-full"
                :class="rankAccentBarClass"
                :style="{ width: `${rankProgressPercent}%` }"
              />
            </div>

            <div class="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-on-surface-variant">
              <span class="font-medium">
                Hari ini <strong class="font-mono text-on-surface">+{{ todayXp }} XP</strong>
              </span>
              <span
                v-if="comboCount >= 2"
                class="combo-pop px-1.5 py-0.5 rounded-full bg-primary/15 text-primary font-mono font-bold"
              >
                Combo x{{ comboMultiplier }}
              </span>
              <span v-else class="font-mono text-outline">
                {{ xpToNextLevel > 0 ? `${xpToNextLevel} XP lagi` : 'Max Rank' }}
              </span>
            </div>
          </div>

          <!-- 2-Pill Switcher: Pulse | Quests -->
          <div
            class="grid grid-cols-2 gap-1 p-1 mb-3 rounded-xl bg-surface-container-low border border-surface-variant"
            role="tablist"
            aria-label="Study Hub sections"
          >
            <button
              type="button"
              role="tab"
              :aria-selected="pulseHubTab === 'pulse'"
              @click="pulseHubTab = 'pulse'"
              class="py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5"
              :class="pulseHubTab === 'pulse'
                ? 'bg-surface-bright text-on-surface shadow-2xs border border-surface-variant/80'
                : 'text-on-surface-variant hover:text-on-surface'"
            >
              <span>Pulse</span>
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="pulseHubTab === 'quests'"
              @click="pulseHubTab = 'quests'"
              class="py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5"
              :class="pulseHubTab === 'quests'
                ? 'bg-surface-bright text-on-surface shadow-2xs border border-surface-variant/80'
                : 'text-on-surface-variant hover:text-on-surface'"
            >
              <span>Quests</span>
              <span
                v-if="claimableQuestsCount > 0"
                class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-status-online-surface text-status-online text-[10px] font-mono leading-none"
              >
                <span class="w-1.5 h-1.5 rounded-full bg-status-online quest-ready-pulse" aria-hidden="true" />
                {{ claimableQuestsCount }}
              </span>
              <span v-else class="text-[10px] font-mono text-outline">
                {{ completedQuestsCount }}/{{ dailyQuests.length }}
              </span>
            </button>
          </div>

          <!-- Tab 1: Daily Pulse & 7-Day Heatmap -->
          <div v-if="pulseHubTab === 'pulse'">
            <div class="grid grid-cols-2 gap-2 mb-3">
              <div class="p-2.5 rounded-xl bg-surface-container-low border border-surface-variant">
                <div class="text-lg font-extrabold font-mono text-primary leading-tight">
                  {{ liveTodayFocusMinutes }}m
                </div>
                <div class="text-[11px] text-on-surface-variant mt-0.5">
                  {{ focusStore.isRunning ? `Aktif · ${focusStore.formattedTime}` : `${focusStore.todaySessionsCount} sesi fokus` }}
                </div>
              </div>
              <div class="p-2.5 rounded-xl bg-surface-container-low border border-surface-variant">
                <div class="text-lg font-extrabold font-mono text-status-online leading-tight">
                  {{ taskStore.todayCompletedCount }}
                </div>
                <div class="text-[11px] text-on-surface-variant mt-0.5">
                  Task kelar hari ini
                </div>
              </div>
            </div>

            <!-- 7-Day Activity Heatmap & Streak -->
            <div class="mb-3 p-2.5 rounded-xl bg-surface-container-low border border-surface-variant">
              <div class="flex items-center justify-between mb-2">
                <span class="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                  7 Hari Terakhir
                </span>
                <span class="inline-flex items-center gap-1 text-[11px] font-bold text-primary">
                  <Icon name="material-symbols:bolt" class="text-[13px]" aria-hidden="true" />
                  <span>{{ currentStreak }} hari streak</span>
                </span>
              </div>
              <div class="grid grid-cols-7 gap-1.5">
                <div
                  v-for="day in last7Days"
                  :key="day.dateKey"
                  class="flex flex-col items-center gap-1"
                  :title="`${day.dayLabel}: ${day.done} task · ${day.minutes}m fokus`"
                >
                  <span
                    class="w-full aspect-square rounded-md border transition-colors"
                    :class="[
                      day.level === 0 ? 'bg-surface-container border-surface-variant/60' : '',
                      day.level === 1 ? 'bg-primary/35 border-primary/40' : '',
                      day.level === 2 ? 'bg-primary/75 border-primary/80' : '',
                      day.level === 3 ? 'bg-status-online border-status-online' : '',
                      day.isToday ? 'ring-1 ring-on-surface/50' : ''
                    ]"
                  />
                  <span
                    class="text-[9px] font-mono"
                    :class="day.isToday ? 'font-bold text-on-surface' : 'text-outline'"
                  >
                    {{ day.dayLabel.slice(0, 2) }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Tab 2: Daily Study Quests & Badges -->
          <div v-else class="space-y-2.5 mb-3">
            <div class="space-y-1.5">
              <div
                v-for="quest in dailyQuests"
                :key="quest.id"
                class="p-2 rounded-xl bg-surface-container-low border transition-colors"
                :class="quest.canClaim
                  ? 'border-status-online/50 bg-status-online-surface/40'
                  : 'border-surface-variant'"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-on-surface leading-snug min-w-0 truncate">
                    {{ quest.title }}
                  </span>
                  <button
                    v-if="quest.canClaim"
                    type="button"
                    @click="handleClaimQuest(quest.id, $event)"
                    class="combo-pop px-2 py-0.5 rounded-lg bg-status-online text-on-secondary text-[10px] font-extrabold hover:opacity-90 active:scale-95 transition-all shrink-0 whitespace-nowrap"
                  >
                    Claim +{{ quest.rewardXp }} XP
                  </button>
                  <span
                    v-else-if="quest.claimed"
                    class="inline-flex items-center gap-0.5 text-[10px] font-bold text-status-online shrink-0"
                  >
                    <Icon name="material-symbols:check-circle" class="text-[13px]" aria-hidden="true" />
                    <span>Klaim</span>
                  </span>
                  <span v-else class="text-[10px] font-mono text-on-surface-variant shrink-0 whitespace-nowrap">
                    {{ quest.progress }}/{{ quest.target }} · <span class="text-primary font-bold">+{{ quest.rewardXp }}</span>
                  </span>
                </div>

                <div class="mt-1.5 h-1.5 w-full rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    class="xp-bar-fill h-full rounded-full"
                    :class="quest.completed ? 'bg-status-online' : 'bg-primary'"
                    :style="{ width: `${quest.percent}%` }"
                  />
                </div>
              </div>
            </div>

            <!-- Compact Badges Strip -->
            <div class="p-2.5 rounded-xl bg-surface-container-low border border-surface-variant">
              <div class="flex items-center justify-between mb-2">
                <span class="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Badges
                </span>
                <span class="text-[10px] font-mono font-bold text-primary">
                  {{ unlockedBadgesCount }}/{{ badges.length }}
                </span>
              </div>
              <div class="grid grid-cols-5 gap-1.5">
                <div
                  v-for="badge in badges"
                  :key="badge.id"
                  class="flex flex-col items-center gap-1 p-1.5 rounded-lg border text-center transition-colors"
                  :class="badge.unlocked
                    ? 'bg-primary/12 border-primary/35 text-primary'
                    : 'bg-surface-container border-surface-variant/60 text-outline opacity-50'"
                  :title="`${badge.title} — ${badge.description}${badge.unlocked ? ' (Terbuka)' : ' (Terkunci)'}`"
                  :aria-label="`${badge.title}: ${badge.unlocked ? 'Terbuka' : 'Terkunci'}`"
                >
                  <Icon :name="badge.icon" class="text-[16px]" aria-hidden="true" />
                  <span class="text-[8px] font-bold leading-tight truncate w-full">
                    {{ badge.title.split(' ')[0] }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <NuxtLink
            to="/execute"
            @click="closePulsePopover"
            class="w-full py-2 px-3 rounded-xl bg-primary text-on-primary text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-primary-container transition-colors"
          >
            <Icon name="material-symbols:bolt" class="text-[16px]" aria-hidden="true" />
            <span>{{ focusStore.isRunning ? 'Lihat Sesi Fokus' : 'Mulai Fokus' }}</span>
          </NuxtLink>
        </div>
      </div>

      <!-- Top Navigation Pill (Desktop only; mobile uses thumb-zone Bottom Tab Bar) -->
      <nav
        aria-label="Primary Navigation"
        class="hidden md:inline-flex md:order-2 items-center gap-1 p-1 rounded-xl bg-surface-container-low border border-surface-variant"
      >
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          :data-tour="item.to === '/execute' ? 'nav-execute' : (item.to === '/share' ? 'nav-share' : undefined)"
          class="flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap min-h-9"
          :class="isLinkActive(item.to)
            ? 'bg-primary text-on-primary font-semibold shadow-xs'
            : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high/70'"
        >
          <Icon :name="item.icon" class="text-[16px] shrink-0" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </nav>

      <!-- Right Compact Utility Icons -->
      <div class="order-2 md:order-3 flex items-center gap-1.5 shrink-0">
        <!-- Ambient Sound 1-Tap Equalizer Toggle -->
        <button
          type="button"
          @click="handleToggleAmbientQuick"
          class="min-h-9 min-w-9 px-2 rounded-xl border transition-all flex items-center justify-center active:scale-95"
          :class="isAmbientPlaying
            ? 'bg-primary/12 border-primary/30 text-primary'
            : 'bg-surface-container-low border-surface-variant text-on-surface-variant hover:text-primary'"
          :title="isAmbientPlaying ? 'Pause ambient sound' : 'Play ambient focus sound'"
          :aria-label="isAmbientPlaying ? 'Pause ambient sound' : 'Play ambient focus sound'"
          :aria-pressed="isAmbientPlaying"
        >
          <span v-if="isAmbientPlaying" class="nav-eq" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <Icon v-else name="material-symbols:headphones" class="text-[18px]" aria-hidden="true" />
        </button>

        <!-- Document Picture-in-Picture Focus Anchor Trigger -->
        <button
          v-if="isSupported"
          @click="togglePiP()"
          class="hidden sm:flex p-1.5 min-h-9 min-w-9 text-on-surface-variant hover:bg-surface-container-low hover:text-primary rounded-lg transition-colors items-center justify-center"
          :class="{ 'bg-secondary/20 text-secondary': pipWindow }"
          :aria-pressed="!!pipWindow"
          aria-label="Open floating focus window (Picture-in-Picture)"
        >
          <Icon name="material-symbols:picture-in-picture-alt" class="text-[18px]" aria-hidden="true" />
        </button>

        <!-- Colour scheme toggle (Desktop inline; mobile available inside Profile popover) -->
        <button
          @click="toggleColorMode"
          class="hidden sm:flex p-1.5 min-h-9 min-w-9 text-on-surface-variant hover:bg-surface-container-low hover:text-primary rounded-lg transition-colors items-center justify-center"
          :aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
          :aria-pressed="isDark"
        >
          <Icon :name="isDark ? 'material-symbols:light-mode' : 'material-symbols:dark-mode'" class="text-[18px]" aria-hidden="true" />
        </button>

        <button
          @click="requestNotificationPermission"
          :aria-label="isPermissionGranted ? 'Notifications active' : 'Enable push notifications'"
          :title="isPermissionGranted ? 'Notifications active' : 'Enable push notifications'"
          class="hidden sm:flex p-1.5 min-h-9 min-w-9 text-on-surface-variant hover:bg-surface-container-low rounded-lg transition-colors items-center justify-center relative"
          :class="{ 'text-primary': isPermissionGranted }"
        >
          <Icon :name="isPermissionGranted ? 'material-symbols:notifications-active' : 'material-symbols:notifications'" class="text-[18px]" aria-hidden="true" />
          <span
            v-if="isPermissionGranted"
            class="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-status-online ring-1 ring-surface"
            aria-hidden="true"
          />
        </button>

        <!-- Sign In CTA when unauthenticated; Profile Popover when signed in -->
        <NuxtLink
          v-if="authStore.isResolved && !authStore.user"
          to="/login"
          class="ml-1 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-9 rounded-lg bg-primary text-on-primary text-xs font-bold hover:bg-primary-container transition-colors shadow-2xs"
        >
          <Icon name="material-symbols:login" class="text-[16px]" aria-hidden="true" />
          <span>Sign in</span>
        </NuxtLink>

        <!-- User Profile Avatar Dropdown Trigger (Native Popover API) -->
        <div v-else class="relative ml-0.5">
          <button
            ref="profileTriggerRef"
            type="button"
            popovertarget="profile-menu-popover"
            class="flex items-center gap-1 p-0.5 rounded-full hover:bg-surface-container-low transition-all border border-transparent hover:border-surface-variant"
            :class="{ 'bg-surface-container-low border-surface-variant': isProfileMenuOpen }"
            title="Profile Menu"
            aria-label="Profile Menu"
            aria-haspopup="menu"
            :aria-expanded="isProfileMenuOpen"
          >
            <UserAvatar :src="authStore.user?.avatarUrl" :name="authStore.user?.name" size="sm" />
          </button>

          <!-- Native Popover Dropdown Menu (top-layer, built-in light-dismiss & Escape) -->
          <div
            id="profile-menu-popover"
            ref="profilePopoverRef"
            popover="auto"
            :style="profilePopoverStyle"
            @beforetoggle="onProfileBeforeToggle"
            @toggle="onProfileToggle"
            class="native-popover m-0 fixed w-72 max-w-[calc(100vw-1.5rem)] bg-surface-bright rounded-2xl border border-surface-variant shadow-2xl p-4 overflow-hidden text-on-surface"
          >
            <!-- User Info Header -->
            <div class="flex items-center gap-3 pb-3 border-b border-surface-variant">
              <UserAvatar :src="authStore.user?.avatarUrl" :name="authStore.user?.name" size="lg" />
              <div class="flex flex-col min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <h4 class="text-sm font-bold text-on-surface truncate">
                    {{ authStore.user?.name || 'Guest User' }}
                  </h4>
                  <span v-if="authStore.user?.isGuest" class="text-xs px-1.5 py-0.5 bg-primary-fixed text-on-primary-fixed rounded font-bold uppercase shrink-0">
                    GUEST
                  </span>
                </div>
                <p class="text-sm text-on-surface-variant truncate mt-0.5">
                  {{ authStore.user?.email || (authStore.user?.isGuest ? 'guest@cognitivelab.local' : 'No email set') }}
                </p>
              </div>
            </div>

            <!-- Cloud Storage Status Info -->
            <div class="my-2 p-2.5 rounded-xl bg-surface-container-low/70 border border-surface-variant flex items-center justify-between text-sm">
              <div class="flex items-center gap-2">
                <Icon name="material-symbols:cloud-done" class="text-[18px]" :class="isRedisConnected ? 'text-emerald-500' : 'text-amber-500'" />
                <span class="font-medium text-on-surface">Upstash Storage</span>
              </div>
              <span class="text-xs font-mono px-2 py-0.5 rounded-full font-bold" :class="isRedisConnected ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'">
                {{ isRedisConnected ? 'Connected' : 'Offline' }}
              </span>
            </div>

            <!-- Menu Options -->
            <div class="pt-1 space-y-1">
              <button
                type="button"
                @click="handleTestPush"
                :disabled="isTestingPush"
                class="flex items-center justify-between gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors disabled:opacity-60"
              >
                <span class="flex items-center gap-3">
                  <Icon name="material-symbols:notifications-active" class="text-[20px] text-primary" aria-hidden="true" />
                  <span>{{ isTestingPush ? 'Mengirim Test...' : 'Test Push Notification' }}</span>
                </span>
                <span
                  class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  :class="isPermissionGranted ? 'bg-status-online-surface text-status-online' : 'bg-surface-container-high text-on-surface-variant'"
                >
                  {{ isPermissionGranted ? 'On' : 'Off' }}
                </span>
              </button>
              <button
                type="button"
                @click="toggleColorMode"
                class="flex sm:hidden items-center justify-between gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors"
              >
                <span class="flex items-center gap-3">
                  <Icon :name="isDark ? 'material-symbols:light-mode' : 'material-symbols:dark-mode'" class="text-[20px] text-primary" aria-hidden="true" />
                  <span>{{ isDark ? 'Light Mode' : 'Dark Mode' }}</span>
                </span>
              </button>
              <button
                type="button"
                @click="toggleSoundFx"
                class="flex items-center justify-between gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors"
              >
                <span class="flex items-center gap-3">
                  <Icon :name="soundFxEnabled ? 'material-symbols:graphic-eq' : 'material-symbols:volume-off'" class="text-[20px] text-primary" aria-hidden="true" />
                  <span>Tactile Sound FX</span>
                </span>
                <span
                  class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  :class="soundFxEnabled ? 'bg-status-online-surface text-status-online' : 'bg-surface-container-high text-on-surface-variant'"
                >
                  {{ soundFxEnabled ? 'On' : 'Off' }}
                </span>
              </button>
              <button
                type="button"
                @click="handleReplayTour"
                class="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors"
              >
                <Icon name="material-symbols:tour" class="text-[20px] text-primary" aria-hidden="true" />
                <span>Panduan Cepat</span>
              </button>
              <button
                type="button"
                @click="handleLogout"
                class="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-error hover:bg-error-container/20 transition-colors"
              >
                <Icon name="material-symbols:logout" class="text-[20px] text-error" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </header>
</template>

<style scoped>
.native-popover {
  opacity: 0;
  transform: scale(0.96) translateY(-4px);
  transition: opacity 150ms ease-out, transform 150ms ease-out, overlay 150ms allow-discrete, display 150ms allow-discrete;
}

.native-popover:popover-open {
  opacity: 1;
  transform: scale(1) translateY(0);
}

@starting-style {
  .native-popover:popover-open {
    opacity: 0;
    transform: scale(0.96) translateY(-4px);
  }
}

.nav-eq {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 13px;
}

.nav-eq span {
  width: 2.5px;
  border-radius: 2px;
  background: currentColor;
  animation: navEqBounce 1.1s ease-in-out infinite;
}

.nav-eq span:nth-child(1) {
  height: 6px;
  animation-delay: 0s;
}

.nav-eq span:nth-child(2) {
  height: 12px;
  animation-delay: 0.2s;
}

.nav-eq span:nth-child(3) {
  height: 8px;
  animation-delay: 0.4s;
}

@keyframes navEqBounce {
  0%, 100% {
    transform: scaleY(0.42);
  }
  50% {
    transform: scaleY(1);
  }
}
</style>
