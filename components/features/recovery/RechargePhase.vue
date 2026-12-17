<script setup lang="ts">
import AppModal from '~/components/ui/AppModal.vue'
import { useFocusStore } from '~/stores/useFocusStore'
import { useAudioNotification } from '~/composables/useAudioNotification'
import { formatLocalDateKey, useMicroDelight } from '~/composables/useMicroDelight'
import { useStudyProgression } from '~/composables/useStudyProgression'

type BreathPhaseKey = 'inhale' | 'hold-in' | 'exhale' | 'hold-out'
type ResetCheckId = 'water' | 'stretch' | 'eyes'

const focusStore = useFocusStore()
const router = useRouter()
const { playCompletionChime } = useAudioNotification()
const {
  soundFxEnabled,
  toggleSoundFx,
  playAddSound,
  playCompleteSound,
  playBreathCue,
  spawnParticleBurst
} = useMicroDelight()
const { awardRechargeXp } = useStudyProgression()

const durationPresets = [5, 10, 15] as const
const selectedMinutes = ref<number>(5)
const secondsRemaining = ref(5 * 60)
const isTimerRunning = ref(false)
const targetEndMs = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | null = null

const activeModal = ref<'breathing' | 'hydrate' | 'stretch' | null>(null)
const hydrationGlasses = ref(0)

// Interactive 4-4-4-4 Box Breathing state (shared by card preview & modal)
const breathingPhase = ref<BreathPhaseKey>('inhale')
const breathingSeconds = ref(4)
const breathingScale = ref(0.72)
const isBreathingActive = ref(false)
const completedBreathCycles = ref(0)
let breathingInterval: ReturnType<typeof setInterval> | null = null
let breathingStartRaf: ReturnType<typeof setTimeout> | null = null

// Quick Brain Reset Checklist state (persisted per local day)
const resetItems: ReadonlyArray<{ id: ResetCheckId; label: string; icon: string }> = [
  { id: 'water', label: 'Minum air', icon: 'material-symbols:water-drop' },
  { id: 'stretch', label: 'Regangkan bahu/leher', icon: 'material-symbols:accessibility-new' },
  { id: 'eyes', label: 'Aturan mata 20-20-20', icon: 'material-symbols:visibility' }
]
const checkedResetIds = ref<ResetCheckId[]>([])
const rechargeBonusClaimed = ref(false)

const HYDRATION_STORAGE_KEY = 'brain_heal_daily_hydration'
const RESET_STORAGE_KEY = 'brain_heal_recharge_checklist_v1'

const breathingPhaseMeta = computed(() => {
  if (breathingPhase.value === 'inhale') {
    return {
      label: 'Tarik Napas',
      shortLabel: 'Inhale',
      ringClass: 'border-primary/80 bg-primary/15 text-primary shadow-[0_0_28px_rgb(var(--color-primary)/0.38)]',
      outerRingClass: 'border-primary/35',
      transitionClass: 'breath-ring-smooth'
    }
  }
  if (breathingPhase.value === 'hold-in') {
    return {
      label: 'Tahan',
      shortLabel: 'Hold',
      ringClass: 'border-primary/70 bg-primary/20 text-on-surface shadow-[0_0_26px_rgb(var(--color-primary)/0.32)] breath-hold-steady',
      outerRingClass: 'border-primary/40',
      transitionClass: 'breath-ring-hold'
    }
  }
  if (breathingPhase.value === 'exhale') {
    return {
      label: 'Hembuskan',
      shortLabel: 'Exhale',
      ringClass: 'border-status-online/75 bg-status-online/12 text-status-online shadow-[0_0_28px_rgb(var(--color-status-online)/0.3)]',
      outerRingClass: 'border-status-online/35',
      transitionClass: 'breath-ring-smooth'
    }
  }
  return {
    label: 'Istirahat',
    shortLabel: 'Hold Out',
    ringClass: 'border-secondary/50 bg-secondary/10 text-secondary shadow-none',
    outerRingClass: 'border-secondary/25',
    transitionClass: 'breath-ring-hold'
  }
})

const resetCompletedCount = computed(() => checkedResetIds.value.length)
const allResetChecked = computed(() => checkedResetIds.value.length >= resetItems.length)

function hydrateDailyRecoveryState() {
  if (typeof window === 'undefined') return
  const todayKey = formatLocalDateKey(new Date())
  try {
    const rawWater = localStorage.getItem(HYDRATION_STORAGE_KEY)
    if (rawWater) {
      const parsed = JSON.parse(rawWater) as { date?: string; glasses?: number }
      if (parsed.date === todayKey) {
        hydrationGlasses.value = Math.max(0, Number(parsed.glasses) || 0)
      }
    }

    const rawReset = localStorage.getItem(RESET_STORAGE_KEY)
    if (rawReset) {
      const parsed = JSON.parse(rawReset) as {
        date?: string
        checked?: ResetCheckId[]
        claimed?: boolean
        cycles?: number
      }
      if (parsed.date === todayKey) {
        checkedResetIds.value = Array.isArray(parsed.checked)
          ? parsed.checked.filter((id): id is ResetCheckId => id === 'water' || id === 'stretch' || id === 'eyes')
          : []
        rechargeBonusClaimed.value = Boolean(parsed.claimed)
        completedBreathCycles.value = Math.max(0, Number(parsed.cycles) || 0)
      }
    }
  } catch {
    // Ignore malformed storage.
  }
}

function persistResetState() {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(RESET_STORAGE_KEY, JSON.stringify({
      date: formatLocalDateKey(new Date()),
      checked: checkedResetIds.value,
      claimed: rechargeBonusClaimed.value,
      cycles: completedBreathCycles.value
    }))
  } catch {
    // Ignore storage errors.
  }
}

function tryAwardRechargeBonus(origin?: { x?: number; y?: number }) {
  const result = awardRechargeXp(origin)
  if (result.gainedXp > 0) {
    rechargeBonusClaimed.value = true
    persistResetState()
    playCompleteSound()
    spawnParticleBurst(
      origin?.x !== undefined && origin?.y !== undefined
        ? { x: origin.x, y: origin.y }
        : undefined
    )
  } else {
    // Already claimed today in progression store
    rechargeBonusClaimed.value = true
    persistResetState()
  }
}

function toggleResetItem(id: ResetCheckId, event: MouseEvent) {
  const exists = checkedResetIds.value.includes(id)
  if (exists) {
    checkedResetIds.value = checkedResetIds.value.filter(item => item !== id)
    playAddSound()
  } else {
    checkedResetIds.value = [...checkedResetIds.value, id]
    playAddSound()
    if (id === 'water' && hydrationGlasses.value === 0) {
      addWaterGlass()
    }
  }
  persistResetState()

  if (checkedResetIds.value.length >= resetItems.length && !rechargeBonusClaimed.value) {
    tryAwardRechargeBonus({ x: event.clientX, y: event.clientY })
  }
}

function addWaterGlass() {
  hydrationGlasses.value += 1
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(HYDRATION_STORAGE_KEY, JSON.stringify({
        date: formatLocalDateKey(new Date()),
        glasses: hydrationGlasses.value
      }))
    } catch {
      // Ignore storage errors.
    }
  }
}

const formattedTime = computed(() => {
  const m = Math.floor(secondsRemaining.value / 60)
  const s = secondsRemaining.value % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
})

function syncFromWallClock() {
  if (!isTimerRunning.value || targetEndMs.value === null) return
  const remaining = Math.max(0, Math.ceil((targetEndMs.value - Date.now()) / 1000))
  secondsRemaining.value = remaining
  if (remaining <= 0) {
    pauseRecoveryTimer()
    playCompletionChime()
  }
}

function startRecoveryTimer() {
  if (secondsRemaining.value <= 0) {
    secondsRemaining.value = selectedMinutes.value * 60
  }
  targetEndMs.value = Date.now() + secondsRemaining.value * 1000
  isTimerRunning.value = true
  if (timer) clearInterval(timer)
  timer = setInterval(syncFromWallClock, 500)
  syncFromWallClock()
}

function pauseRecoveryTimer() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  isTimerRunning.value = false
  targetEndMs.value = null
}

function resetRecoveryTimer() {
  pauseRecoveryTimer()
  secondsRemaining.value = selectedMinutes.value * 60
}

function selectRecoveryDuration(minutes: number) {
  selectedMinutes.value = minutes
  pauseRecoveryTimer()
  secondsRemaining.value = minutes * 60
}

function stopBreathingGuide() {
  isBreathingActive.value = false
  if (breathingInterval) {
    clearInterval(breathingInterval)
    breathingInterval = null
  }
  if (breathingStartRaf) {
    clearTimeout(breathingStartRaf)
    breathingStartRaf = null
  }
  breathingPhase.value = 'inhale'
  breathingSeconds.value = 4
  breathingScale.value = 0.72
}

function advanceBreathingPhase() {
  if (breathingPhase.value === 'inhale') {
    breathingPhase.value = 'hold-in'
    breathingScale.value = 1.08
    playBreathCue('hold')
  } else if (breathingPhase.value === 'hold-in') {
    breathingPhase.value = 'exhale'
    breathingScale.value = 0.72
    playBreathCue('exhale')
  } else if (breathingPhase.value === 'exhale') {
    breathingPhase.value = 'hold-out'
    breathingScale.value = 0.72
    playBreathCue('hold')
  } else {
    // Completed a full 4-4-4-4 cycle!
    completedBreathCycles.value += 1
    persistResetState()
    if (!rechargeBonusClaimed.value) {
      tryAwardRechargeBonus()
    }
    breathingPhase.value = 'inhale'
    breathingScale.value = 1.08
    playBreathCue('inhale')
  }
}

function startBreathingGuide() {
  if (breathingInterval) clearInterval(breathingInterval)
  if (breathingStartRaf) clearTimeout(breathingStartRaf)

  isBreathingActive.value = true
  breathingPhase.value = 'inhale'
  breathingSeconds.value = 4
  breathingScale.value = 0.72
  playBreathCue('inhale')

  // Trigger smooth CSS scale expansion from 0.72 -> 1.08 on next frame
  breathingStartRaf = setTimeout(() => {
    if (isBreathingActive.value && breathingPhase.value === 'inhale') {
      breathingScale.value = 1.08
    }
  }, 40)

  breathingInterval = setInterval(() => {
    if (breathingSeconds.value > 1) {
      breathingSeconds.value -= 1
    } else {
      breathingSeconds.value = 4
      advanceBreathingPhase()
    }
  }, 1000)
}

function toggleCardBreathing() {
  if (isBreathingActive.value) {
    stopBreathingGuide()
  } else {
    startBreathingGuide()
  }
}

function openBreathingGuide() {
  activeModal.value = 'breathing'
  if (!isBreathingActive.value) {
    startBreathingGuide()
  }
}

function closeBreathingModal() {
  activeModal.value = null
  stopBreathingGuide()
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    syncFromWallClock()
  }
}

onMounted(() => {
  focusStore.resetEnergyPoints()
  hydrateDailyRecoveryState()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
  if (breathingInterval) clearInterval(breathingInterval)
  if (breathingStartRaf) clearTimeout(breathingStartRaf)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})

function endBreakEarly() {
  pauseRecoveryTimer()
  stopBreathingGuide()
  focusStore.resetEnergyPoints()
  router.push('/')
}
</script>

<template>
  <div class="relative min-h-[calc(100dvh-120px)] flex flex-col items-center justify-center text-center p-4 overflow-hidden">
    <!-- Ambient Breathing Radial Background -->
    <div class="absolute inset-0 soft-gradient opacity-30 z-0 pointer-events-none" />
    <div class="absolute inset-0 z-0 flex items-center justify-center pointer-events-none">
      <div class="w-[50vw] h-[50vw] max-w-[600px] max-h-[600px] rounded-full bg-secondary-fixed opacity-20 blur-3xl breathe-animation" />
    </div>

    <div class="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center">
      <!-- Header -->
      <header class="mb-5 flex flex-col items-center">
        <div class="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-secondary/12 border border-secondary/25 zeroman-edge flex items-center justify-center mb-3 shadow-sm">
          <Icon name="material-symbols:self-improvement" class="text-[52px] sm:text-[64px] text-secondary" aria-hidden="true" />
        </div>
        <h1 class="text-headline-lg md:text-display-lg font-bold text-primary">Recharge Phase</h1>
        <p class="text-xs sm:text-sm text-on-surface-variant mt-1">
          Segarkan otak sebentar biar materi belajar makin nempel.
        </p>
      </header>

      <!-- Timer Section -->
      <section class="mb-6 relative flex flex-col items-center gap-4">
        <!-- Duration Presets -->
        <div class="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-container-low border border-surface-variant zeroman-edge" role="group" aria-label="Recovery duration">
          <button
            v-for="mins in durationPresets"
            :key="mins"
            type="button"
            @click="selectRecoveryDuration(mins)"
            :aria-pressed="selectedMinutes === mins"
            class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors"
            :class="selectedMinutes === mins
              ? 'bg-secondary text-on-secondary shadow-2xs'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'"
          >
            {{ mins }}m
          </button>
        </div>

        <div class="w-56 h-56 md:w-64 md:h-64 rounded-full border-4 border-surface-container-highest flex flex-col items-center justify-center relative bg-surface-container-low zeroman-edge shadow-md">
          <div class="font-mono text-display-lg font-bold text-primary z-10 text-5xl">
            {{ formattedTime }}
          </div>
          <div class="text-label-md text-on-surface-variant uppercase tracking-widest mt-2 z-10 font-semibold">
            {{ isTimerRunning ? 'Recovery Remaining' : (secondsRemaining === 0 ? 'Recharge Complete' : 'Ready to Recharge') }}
          </div>
        </div>

        <!-- Start / Pause & Reset Controls -->
        <div class="flex items-center gap-2.5">
          <button
            type="button"
            @click="isTimerRunning ? pauseRecoveryTimer() : startRecoveryTimer()"
            class="min-h-11 px-5 py-2 rounded-full bg-secondary text-on-secondary font-bold text-sm shadow-sm hover:opacity-90 active:scale-95 transition-all inline-flex items-center gap-1.5"
          >
            <Icon :name="isTimerRunning ? 'material-symbols:pause' : 'material-symbols:play-arrow'" class="text-[20px]" aria-hidden="true" />
            <span>{{ isTimerRunning ? 'Pause' : 'Start Break' }}</span>
          </button>
          <button
            type="button"
            @click="resetRecoveryTimer"
            class="min-h-11 px-4 py-2 rounded-full border border-surface-variant bg-surface-container-low zeroman-edge text-on-surface-variant hover:text-primary hover:border-primary/40 font-semibold text-sm active:scale-95 transition-all inline-flex items-center gap-1"
            aria-label="Reset recovery timer"
          >
            <Icon name="material-symbols:refresh" class="text-[18px]" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </section>

      <!-- Quick Brain Reset Checklist (+10 XP Daily Bonus) -->
      <section
        class="w-full mb-6 rounded-2xl bg-surface-container-low border border-surface-variant zeroman-edge p-4 sm:p-5 text-left"
        aria-label="Quick Brain Reset Checklist"
      >
        <div class="flex items-center justify-between gap-2 flex-wrap mb-3">
          <div class="flex items-center gap-2">
            <Icon name="material-symbols:bolt" class="text-[18px] text-primary shrink-0" aria-hidden="true" />
            <h2 class="text-sm sm:text-base font-bold text-on-surface">Quick Brain Reset</h2>
            <span class="text-xs font-mono text-on-surface-variant">
              ({{ resetCompletedCount }}/{{ resetItems.length }})
            </span>
          </div>

          <span
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors"
            :class="rechargeBonusClaimed
              ? 'bg-status-online/15 text-status-online border-status-online/35'
              : 'bg-primary/12 text-primary border-primary/25'"
          >
            <Icon
              :name="rechargeBonusClaimed ? 'material-symbols:check-circle' : 'material-symbols:bolt'"
              class="text-[13px]"
              aria-hidden="true"
            />
            <span>{{ rechargeBonusClaimed ? '+10 XP Recharge Diraih' : 'Bonus +10 XP Hari Ini' }}</span>
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            v-for="item in resetItems"
            :key="item.id"
            type="button"
            @click="toggleResetItem(item.id, $event)"
            :aria-pressed="checkedResetIds.includes(item.id)"
            class="min-h-11 px-3.5 py-2.5 rounded-xl border text-left transition-all active:scale-[0.98] flex items-center gap-2.5"
            :class="checkedResetIds.includes(item.id)
              ? 'bg-status-online/12 border-status-online/45 text-on-surface'
              : 'bg-surface-container border-surface-variant/80 text-on-surface-variant hover:border-primary/40 hover:text-on-surface'"
          >
            <span
              class="w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors"
              :class="checkedResetIds.includes(item.id)
                ? 'bg-status-online text-on-secondary'
                : 'bg-surface-container-high border border-outline-variant/50'"
            >
              <Icon v-if="checkedResetIds.includes(item.id)" name="material-symbols:check" class="text-[14px]" aria-hidden="true" />
            </span>
            <Icon :name="item.icon" class="text-[17px] shrink-0" :class="checkedResetIds.includes(item.id) ? 'text-status-online' : 'text-primary'" aria-hidden="true" />
            <span class="text-xs sm:text-sm font-semibold leading-tight">{{ item.label }}</span>
          </button>
        </div>

        <p class="mt-2.5 text-[11px] text-on-surface-variant">
          {{ rechargeBonusClaimed
            ? 'Mantap! Bonus +10 XP Recharge hari ini sudah masuk.'
            : (allResetChecked ? 'Semua langkah selesai!' : 'Centang 3 langkah di atas atau selesaikan 1 siklus Box Breathing untuk +10 XP.') }}
        </p>
      </section>

      <!-- Guided Activity Cards (3 Bento Items) -->
      <section class="w-full grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
        <!-- Card 1: Interactive Phase-Synced Box Breathing -->
        <div
          class="bg-surface-container-low rounded-2xl p-5 shadow-sm border border-surface-variant zeroman-edge hover:border-primary/35 transition-all text-left flex flex-col h-full"
          :class="{ 'focus-card-living': isBreathingActive }"
        >
          <div class="flex items-center justify-between gap-2 mb-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-9 h-9 rounded-xl bg-secondary-container flex items-center justify-center text-on-secondary-container shrink-0">
                <Icon name="material-symbols:air" class="text-[19px]" aria-hidden="true" />
              </div>
              <h2 class="text-base font-bold text-primary truncate">Box Breathing</h2>
            </div>
            <span class="text-[11px] font-mono px-2 py-0.5 rounded-full bg-surface-container border border-surface-variant/80 text-on-surface-variant shrink-0">
              {{ completedBreathCycles }} siklus
            </span>
          </div>

          <!-- Interactive Mini Phase-Synced Ring Preview -->
          <div class="my-2 py-3 flex items-center justify-center">
            <div class="relative w-24 h-24 flex items-center justify-center">
              <div
                class="absolute inset-0 rounded-full border border-dashed opacity-55 transition-colors duration-700"
                :class="breathingPhaseMeta.outerRingClass"
              />
              <div
                class="w-20 h-20 rounded-full border-2 flex flex-col items-center justify-center text-center"
                :class="[breathingPhaseMeta.ringClass, breathingPhaseMeta.transitionClass]"
                :style="{ transform: `scale(${isBreathingActive ? breathingScale : 0.86})` }"
              >
                <span class="text-[10px] font-bold uppercase tracking-wider leading-none">
                  {{ isBreathingActive ? breathingPhaseMeta.shortLabel : '4-4-4-4' }}
                </span>
                <span class="text-lg font-mono font-extrabold leading-tight mt-0.5">
                  {{ isBreathingActive ? `${breathingSeconds}s` : 'Siap' }}
                </span>
              </div>
            </div>
          </div>

          <p class="text-xs text-on-surface-variant mb-4 flex-grow leading-relaxed">
            Inhale 4s, hold 4s, exhale 4s, hold 4s untuk meredakan kortisol &amp; mengaktifkan saraf vagus.
          </p>

          <div class="flex items-center gap-2">
            <button
              type="button"
              @click="toggleCardBreathing"
              class="flex-1 min-h-10 py-2 px-3 rounded-xl font-semibold text-xs transition-all inline-flex items-center justify-center gap-1.5"
              :class="isBreathingActive
                ? 'bg-status-online/15 text-status-online border border-status-online/40 hover:bg-status-online/25'
                : 'bg-primary text-on-primary hover:opacity-95'"
            >
              <Icon :name="isBreathingActive ? 'material-symbols:pause' : 'material-symbols:play-arrow'" class="text-[17px]" aria-hidden="true" />
              <span>{{ isBreathingActive ? 'Jeda' : 'Mulai' }}</span>
            </button>
            <button
              type="button"
              @click="openBreathingGuide"
              class="min-h-10 px-3 py-2 rounded-xl border border-surface-variant bg-surface-container text-on-surface-variant hover:text-primary hover:border-primary/40 text-xs font-semibold transition-colors inline-flex items-center gap-1"
              title="Buka panduan layar penuh"
              aria-label="Buka panduan Box Breathing layar penuh"
            >
              <Icon name="material-symbols:open-in-new" class="text-[15px]" aria-hidden="true" />
              <span>Fokus</span>
            </button>
          </div>
        </div>

        <!-- Card 2: Hydrate -->
        <div class="bg-surface-container-low rounded-2xl p-5 shadow-sm border border-surface-variant zeroman-edge hover:border-primary/35 transition-all text-left flex flex-col h-full">
          <div class="flex items-center gap-2.5 mb-3">
            <div class="w-9 h-9 rounded-xl bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0">
              <Icon name="material-symbols:water-drop" class="text-[19px]" aria-hidden="true" />
            </div>
            <h2 class="text-base font-bold text-primary">Hydration</h2>
          </div>
          <p class="text-xs text-on-surface-variant mb-5 flex-grow leading-relaxed">
            Minum segelas air putih. Jaringan otak terdiri dari 73% air; dehidrasi ringan langsung menurunkan fokus.
          </p>
          <button
            type="button"
            @click="activeModal = 'hydrate'"
            class="w-full min-h-10 py-2.5 rounded-xl border border-surface-variant bg-surface-container text-primary text-xs font-semibold hover:border-primary/40 hover:bg-surface-container-high transition-colors"
          >
            Log Intake ({{ hydrationGlasses }} gelas)
          </button>
        </div>

        <!-- Card 3: Stretch -->
        <div class="bg-surface-container-low rounded-2xl p-5 shadow-sm border border-surface-variant zeroman-edge hover:border-primary/35 transition-all text-left flex flex-col h-full">
          <div class="flex items-center gap-2.5 mb-3">
            <div class="w-9 h-9 rounded-xl bg-tertiary-fixed flex items-center justify-center text-on-tertiary-fixed shrink-0">
              <Icon name="material-symbols:accessibility-new" class="text-[19px]" aria-hidden="true" />
            </div>
            <h2 class="text-base font-bold text-primary">Stretch &amp; Move</h2>
          </div>
          <p class="text-xs text-on-surface-variant mb-5 flex-grow leading-relaxed">
            Berdiri dan lakukan peregangan ringan untuk melancarkan aliran darah otak dan melepas tegang leher.
          </p>
          <button
            type="button"
            @click="activeModal = 'stretch'"
            class="w-full min-h-10 py-2.5 rounded-xl border border-surface-variant bg-surface-container text-primary text-xs font-semibold hover:border-primary/40 hover:bg-surface-container-high transition-colors"
          >
            Lihat Rutinitas
          </button>
        </div>
      </section>

      <!-- Action Button -->
      <div class="flex justify-center w-full">
        <button
          type="button"
          @click="endBreakEarly"
          class="px-8 py-3.5 rounded-full border border-surface-variant bg-surface-container-low zeroman-edge text-on-surface-variant hover:text-primary hover:border-primary/40 font-semibold transition-all"
        >
          Return to Dashboard
        </button>
      </div>
    </div>

    <!-- Modals for Guided Activities -->
    <!-- Box Breathing Modal (Interactive Phase-Synced 4-4-4-4 Ring) -->
    <AppModal :isOpen="activeModal === 'breathing'" title="Guided Box Breathing (4-4-4-4)" @close="closeBreathingModal">
      <div class="flex flex-col items-center justify-center py-4 text-center">
        <!-- Top Status Pills -->
        <div class="w-full flex items-center justify-between gap-2 mb-5">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container border border-surface-variant text-xs font-mono text-on-surface-variant">
            <Icon name="material-symbols:air" class="text-[14px] text-primary" aria-hidden="true" />
            <span>{{ completedBreathCycles }} siklus selesai</span>
          </span>

          <button
            type="button"
            @click="toggleSoundFx"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container border border-surface-variant text-xs font-semibold text-on-surface-variant hover:text-primary transition-colors"
            :aria-pressed="soundFxEnabled"
          >
            <Icon :name="soundFxEnabled ? 'material-symbols:volume-down' : 'material-symbols:volume-off'" class="text-[15px]" aria-hidden="true" />
            <span>{{ soundFxEnabled ? 'Cue On' : 'Cue Muted' }}</span>
          </button>
        </div>

        <!-- Phase-Synced Animated Breathing Ring -->
        <div class="relative w-52 h-52 flex items-center justify-center mb-6">
          <div
            class="absolute inset-2 rounded-full border-2 border-dashed opacity-50 transition-colors duration-700"
            :class="breathingPhaseMeta.outerRingClass"
          />
          <div
            class="w-40 h-40 rounded-full border-4 flex flex-col items-center justify-center"
            :class="[breathingPhaseMeta.ringClass, breathingPhaseMeta.transitionClass]"
            :style="{ transform: `scale(${breathingScale})` }"
          >
            <span class="text-xs font-bold uppercase tracking-widest opacity-85">
              {{ breathingPhaseMeta.shortLabel }}
            </span>
            <span class="text-lg font-extrabold mt-0.5 leading-tight">
              {{ breathingPhaseMeta.label }}
            </span>
            <span class="text-3xl font-mono mt-1 font-extrabold">
              {{ breathingSeconds }}s
            </span>
          </div>
        </div>

        <!-- 4-Phase Progress Indicator -->
        <div class="grid grid-cols-4 gap-1.5 w-full max-w-xs mb-5">
          <div
            v-for="step in ([
              { key: 'inhale', label: 'Inhale' },
              { key: 'hold-in', label: 'Hold' },
              { key: 'exhale', label: 'Exhale' },
              { key: 'hold-out', label: 'Rest' }
            ] as const)"
            :key="step.key"
            class="py-1 rounded-lg text-[11px] font-semibold border transition-colors"
            :class="breathingPhase === step.key
              ? (step.key === 'exhale'
                ? 'bg-status-online/15 border-status-online/50 text-status-online'
                : 'bg-primary/15 border-primary/50 text-primary')
              : 'bg-surface-container border-surface-variant/60 text-on-surface-variant'"
          >
            {{ step.label }}
          </div>
        </div>

        <p class="text-xs sm:text-sm text-on-surface-variant max-w-sm leading-relaxed mb-4">
          Fokus pada napas diafragma. Selesaikan 1 siklus penuh untuk membuka bonus <strong class="text-primary">+10 XP Recharge</strong> harian.
        </p>

        <button
          type="button"
          @click="isBreathingActive ? stopBreathingGuide() : startBreathingGuide()"
          class="min-h-10 px-5 py-2 rounded-full border border-surface-variant bg-surface-container text-xs font-bold text-on-surface hover:border-primary/40 hover:text-primary transition-colors inline-flex items-center gap-1.5"
        >
          <Icon :name="isBreathingActive ? 'material-symbols:pause' : 'material-symbols:play-arrow'" class="text-[17px]" aria-hidden="true" />
          <span>{{ isBreathingActive ? 'Jeda Latihan' : 'Lanjutkan' }}</span>
        </button>
      </div>
    </AppModal>

    <!-- Hydration Modal -->
    <AppModal :isOpen="activeModal === 'hydrate'" title="Hydration Tracker" @close="activeModal = null">
      <div class="text-center py-4 space-y-4">
        <Icon name="material-symbols:local-drink" class="text-6xl text-primary" aria-hidden="true" />
        <h3 class="text-xl font-bold text-primary">Logged Today: {{ hydrationGlasses }} Gelas ({{ hydrationGlasses * 250 }} ml)</h3>
        <div class="flex justify-center gap-4">
          <button
            type="button"
            @click="addWaterGlass"
            class="px-6 py-3 bg-primary text-on-primary rounded-xl font-semibold hover:opacity-95 active:scale-95 transition-all"
          >
            + Tambah 1 Gelas (250ml)
          </button>
        </div>
      </div>
    </AppModal>

    <!-- Stretch Routine Modal -->
    <AppModal :isOpen="activeModal === 'stretch'" title="Post-Focus Stretch Routine" @close="activeModal = null">
      <div class="space-y-3 text-left">
        <div class="p-3.5 bg-surface-container-low rounded-xl border border-surface-variant zeroman-edge">
          <h4 class="font-bold text-primary">1. Neck Roll (30s)</h4>
          <p class="text-sm text-on-surface-variant">Putar leher perlahan searah dan berlawanan jarum jam untuk melepas tegang bahu.</p>
        </div>
        <div class="p-3.5 bg-surface-container-low rounded-xl border border-surface-variant zeroman-edge">
          <h4 class="font-bold text-primary">2. Shoulder Shrugs &amp; Retraction (30s)</h4>
          <p class="text-sm text-on-surface-variant">Angkat bahu ke telinga, tahan 2 detik, lalu tarik tulang belikat ke belakang.</p>
        </div>
        <div class="p-3.5 bg-surface-container-low rounded-xl border border-surface-variant zeroman-edge">
          <h4 class="font-bold text-primary">3. Standing Torso Twist (30s)</h4>
          <p class="text-sm text-on-surface-variant">Berdiri tegak dan putar badan pelan ke kanan dan kiri untuk menyegarkan postur.</p>
        </div>
      </div>
    </AppModal>
  </div>
</template>

<style scoped>
.breath-ring-smooth {
  transition:
    transform 3.85s cubic-bezier(0.37, 0, 0.63, 1),
    border-color 0.6s ease,
    background-color 0.6s ease,
    box-shadow 0.6s ease,
    color 0.4s ease;
  will-change: transform;
}

.breath-ring-hold {
  transition:
    border-color 0.5s ease,
    background-color 0.5s ease,
    box-shadow 0.5s ease,
    color 0.4s ease;
}

.breath-hold-steady {
  animation: breathHoldPulse 1.6s ease-in-out infinite;
}

@keyframes breathHoldPulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.84; }
}

@media (prefers-reduced-motion: reduce) {
  .breath-ring-smooth,
  .breath-ring-hold {
    transition: none !important;
  }

  .breath-hold-steady {
    animation: none !important;
  }
}
</style>
