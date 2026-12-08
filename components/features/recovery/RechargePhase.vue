<script setup lang="ts">
import AppModal from '~/components/ui/AppModal.vue'
import { useFocusStore } from '~/stores/useFocusStore'
import { useAudioNotification } from '~/composables/useAudioNotification'

const focusStore = useFocusStore()
const router = useRouter()
const { playCompletionChime } = useAudioNotification()

const durationPresets = [5, 10, 15] as const
const selectedMinutes = ref<number>(5)
const secondsRemaining = ref(5 * 60)
const isTimerRunning = ref(false)
const targetEndMs = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | null = null

const activeModal = ref<'breathing' | 'hydrate' | 'stretch' | null>(null)
const hydrationGlasses = ref(0)
const breathingPhase = ref<'Inhale' | 'Hold' | 'Exhale' | 'Hold (Out)'>('Inhale')
const breathingSeconds = ref(4)
let breathingInterval: ReturnType<typeof setInterval> | null = null

const HYDRATION_STORAGE_KEY = 'brain_heal_daily_hydration'

function getLocalDateKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function hydrateWaterCount() {
  if (typeof window === 'undefined') return
  try {
    const raw = localStorage.getItem(HYDRATION_STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as { date?: string; glasses?: number }
    if (parsed.date === getLocalDateKey()) {
      hydrationGlasses.value = Math.max(0, Number(parsed.glasses) || 0)
    }
  } catch {
    // Ignore malformed storage.
  }
}

function addWaterGlass() {
  hydrationGlasses.value += 1
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(HYDRATION_STORAGE_KEY, JSON.stringify({
        date: getLocalDateKey(),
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

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    syncFromWallClock()
  }
}

onMounted(() => {
  focusStore.resetEnergyPoints()
  hydrateWaterCount()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
  if (breathingInterval) clearInterval(breathingInterval)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})

function openBreathingGuide() {
  activeModal.value = 'breathing'
  breathingPhase.value = 'Inhale'
  breathingSeconds.value = 4

  if (breathingInterval) clearInterval(breathingInterval)
  breathingInterval = setInterval(() => {
    if (breathingSeconds.value > 1) {
      breathingSeconds.value--
    } else {
      breathingSeconds.value = 4
      if (breathingPhase.value === 'Inhale') breathingPhase.value = 'Hold'
      else if (breathingPhase.value === 'Hold') breathingPhase.value = 'Exhale'
      else if (breathingPhase.value === 'Exhale') breathingPhase.value = 'Hold (Out)'
      else breathingPhase.value = 'Inhale'
    }
  }, 1000)
}

function endBreakEarly() {
  pauseRecoveryTimer()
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
      <header class="mb-6 flex flex-col items-center">
        <div class="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-secondary/12 border border-secondary/25 flex items-center justify-center mb-3 shadow-sm">
          <Icon name="material-symbols:self-improvement" class="text-[64px] sm:text-[76px] text-secondary" aria-hidden="true" />
        </div>
        <h1 class="text-headline-lg md:text-display-lg font-bold text-primary">Recharge Phase</h1>
      </header>

      <!-- Timer Section -->
      <section class="mb-8 relative flex flex-col items-center gap-4">
        <!-- Duration Presets -->
        <div class="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-container-low border border-surface-variant" role="group" aria-label="Recovery duration">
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

        <div class="w-60 h-60 md:w-68 md:h-68 rounded-full border-4 border-surface-container-highest flex flex-col items-center justify-center relative bg-surface shadow-md">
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
            class="min-h-11 px-4 py-2 rounded-full border border-surface-variant bg-surface-bright text-on-surface-variant hover:text-primary hover:border-primary/40 font-semibold text-sm active:scale-95 transition-all inline-flex items-center gap-1"
            aria-label="Reset recovery timer"
          >
            <Icon name="material-symbols:refresh" class="text-[18px]" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </section>

      <!-- Guided Activity Cards (3 Bento Items) -->
      <section class="w-full grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <!-- Card 1: Box Breathing -->
        <div class="bg-surface rounded-xl p-6 shadow-sm border border-outline-variant hover:border-primary/30 transition-all text-left flex flex-col h-full">
          <div class="flex items-center gap-3 mb-3">
            <div class="w-10 h-10 rounded-full bg-secondary-container flex items-center justify-center text-on-secondary-container shrink-0">
              <Icon name="material-symbols:air" class="text-[20px]" />
            </div>
            <h2 class="text-headline-md font-bold text-primary">Box Breathing</h2>
          </div>
          <p class="text-body-md text-on-surface-variant mb-6 flex-grow">
            Inhale 4s, hold 4s, exhale 4s, hold 4s. Proven method to immediately lower cortisol and reset the vagus nerve.
          </p>
          <button
            @click="openBreathingGuide"
            class="w-full py-3 rounded-lg border border-outline text-primary font-semibold hover:bg-surface-container-low transition-colors"
          >
            Start Guide
          </button>
        </div>

        <!-- Card 2: Hydrate -->
        <div class="bg-surface rounded-xl p-6 shadow-sm border border-outline-variant hover:border-primary/30 transition-all text-left flex flex-col h-full">
          <div class="flex items-center gap-3 mb-3">
            <div class="w-10 h-10 rounded-full bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0">
              <Icon name="material-symbols:water-drop" class="text-[20px]" />
            </div>
            <h2 class="text-headline-md font-bold text-primary">Hydration</h2>
          </div>
          <p class="text-body-md text-on-surface-variant mb-6 flex-grow">
            Drink 8oz of fresh water. Brain tissue is 73% water; mild dehydration causes measurable cognitive slowing.
          </p>
          <button
            @click="activeModal = 'hydrate'"
            class="w-full py-3 rounded-lg border border-outline text-primary font-semibold hover:bg-surface-container-low transition-colors"
          >
            Log Intake ({{ hydrationGlasses }} glasses)
          </button>
        </div>

        <!-- Card 3: Stretch -->
        <div class="bg-surface rounded-xl p-6 shadow-sm border border-outline-variant hover:border-primary/30 transition-all text-left flex flex-col h-full">
          <div class="flex items-center gap-3 mb-3">
            <div class="w-10 h-10 rounded-full bg-tertiary-fixed flex items-center justify-center text-on-tertiary-fixed shrink-0">
              <Icon name="material-symbols:accessibility-new" class="text-[20px]" />
            </div>
            <h2 class="text-headline-md font-bold text-primary">Stretch &amp; Move</h2>
          </div>
          <p class="text-body-md text-on-surface-variant mb-6 flex-grow">
            Stand up and perform light dynamic stretching to restore cerebrovascular blood flow and alleviate neck strain.
          </p>
          <button
            @click="activeModal = 'stretch'"
            class="w-full py-3 rounded-lg border border-outline text-primary font-semibold hover:bg-surface-container-low transition-colors"
          >
            View Routine
          </button>
        </div>
      </section>

      <!-- Action Button -->
      <div class="flex justify-center w-full">
        <button
          @click="endBreakEarly"
          class="px-8 py-3.5 rounded-full border border-outline text-on-surface-variant hover:text-primary hover:bg-surface-container-low font-semibold transition-all"
        >
          Return to Dashboard
        </button>
      </div>
    </div>

    <!-- Modals for Guided Activities -->
    <!-- Box Breathing Modal -->
    <AppModal :isOpen="activeModal === 'breathing'" title="Guided Box Breathing" @close="activeModal = null">
      <div class="flex flex-col items-center justify-center py-6 text-center">
        <div class="w-36 h-36 rounded-full bg-secondary-container text-on-secondary-container flex flex-col items-center justify-center mb-6 transition-all duration-1000 transform breathe-animation">
          <span class="text-2xl font-bold">{{ breathingPhase }}</span>
          <span class="text-4xl font-mono mt-1 font-bold">{{ breathingSeconds }}s</span>
        </div>
        <p class="text-body-md text-on-surface-variant max-w-sm">
          Focus on your diaphragm. Keep your shoulders relaxed and follow the pacing circle.
        </p>
      </div>
    </AppModal>

    <!-- Hydration Modal -->
    <AppModal :isOpen="activeModal === 'hydrate'" title="Hydration Tracker" @close="activeModal = null">
      <div class="text-center py-4 space-y-4">
        <Icon name="material-symbols:local-drink" class="text-6xl text-primary-container" />
        <h3 class="text-xl font-bold text-primary">Logged Today: {{ hydrationGlasses }} Glasses ({{ hydrationGlasses * 250 }} ml)</h3>
        <div class="flex justify-center gap-4">
          <button
            @click="addWaterGlass"
            class="px-6 py-3 bg-primary text-on-primary rounded-lg font-semibold hover:bg-primary-container transition-colors"
          >
            + Add Glass (250ml)
          </button>
        </div>
      </div>
    </AppModal>

    <!-- Stretch Routine Modal -->
    <AppModal :isOpen="activeModal === 'stretch'" title="Post-Focus Stretch Routine" @close="activeModal = null">
      <div class="space-y-4 text-left">
        <div class="p-3 bg-surface-container-low rounded-lg border border-surface-variant">
          <h4 class="font-bold text-primary">1. Neck Roll (30s)</h4>
          <p class="text-sm text-on-surface-variant">Gently roll head clockwise and counterclockwise to release cervical tension.</p>
        </div>
        <div class="p-3 bg-surface-container-low rounded-lg border border-surface-variant">
          <h4 class="font-bold text-primary">2. Shoulder Shrugs & Retraction (30s)</h4>
          <p class="text-sm text-on-surface-variant">Pull shoulders up to ears, then squeeze shoulder blades together behind back.</p>
        </div>
        <div class="p-3 bg-surface-container-low rounded-lg border border-surface-variant">
          <h4 class="font-bold text-primary">3. Standing Torso Twist (30s)</h4>
          <p class="text-sm text-on-surface-variant">Stand upright and twist torso side to side to reactivate spine alignment.</p>
        </div>
      </div>
    </AppModal>
  </div>
</template>
