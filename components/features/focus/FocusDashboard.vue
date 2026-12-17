<script setup lang="ts">
import MiniFocusCompanion from '~/components/features/focus/MiniFocusCompanion.vue'
import { useFocusStore } from '~/stores/useFocusStore'
import { useTaskStore } from '~/stores/useTaskStore'
import { useDocumentPiP } from '~/composables/useDocumentPiP'
import { useAmbientAudio, type AmbientPreset } from '~/composables/useAmbientAudio'
import { useMicroDelight } from '~/composables/useMicroDelight'
import { useStudyProgression } from '~/composables/useStudyProgression'

const focusStore = useFocusStore()
const taskStore = useTaskStore()
const { pipWindow, isSupported, togglePiP } = useDocumentPiP()
const {
  presets: ambientPresets,
  selectedPreset: ambientPreset,
  isPlaying: isAmbientPlaying,
  volume: ambientVolume,
  play: playAmbient,
  pause: pauseAmbient,
  setPreset: setAmbientPreset,
  setVolume: setAmbientVolume
} = useAmbientAudio()
const { playToggleTimerSound, playAddSound } = useMicroDelight()
const { level, rankTitle, comboCount, comboMultiplier } = useStudyProgression()

// Calculate SVG stroke offset for circle progress bar
const strokeDashoffset = computed(() => {
  const totalLength = 880
  const progress = focusStore.progressPercent / 100
  return totalLength - (totalLength * progress)
})

const strokeColor = computed(() => {
  if (focusStore.mode === 'work') return 'rgb(var(--color-primary))'
  if (focusStore.mode === 'quickWork') return 'rgb(var(--color-status-online))'
  return 'rgb(var(--color-secondary))'
})

const modeLabel = computed(() => {
  if (focusStore.mode === 'work') return 'Deep work'
  if (focusStore.mode === 'quickWork') return 'Quick work'
  if (focusStore.mode === 'shortBreak') return 'Short break'
  return 'Long break'
})

const studyTips = [
  'Teknik Feynman: jelaskan ulang dengan bahasamu sendiri setelah 25 menit.',
  'Active Recall: tutup catatanmu dan coba ingat 3 poin utama sebelum lanjut.',
  'Single-tasking: satu blok penuh tanpa pindah tab menjaga konteks prefrontal tetap tajam.',
  'Spaced Repetition: ulangi konsep sulit hari ini, besok, dan 3 hari lagi agar melekat.',
  'Micro-rest: jeda 5 menit tanpa layar membantu hippocampus mengonsolidasi memori.',
  'Chunking: pecah topik rumit jadi 3 potongan kecil lalu tuntaskan satu per satu.'
] as const

const tipIndex = ref(0)
const activeStudyTip = computed(() => studyTips[tipIndex.value % studyTips.length])

function cycleStudyTip() {
  tipIndex.value = (tipIndex.value + 1) % studyTips.length
  playAddSound()
}

watch(
  () => focusStore.todaySessionsCount,
  (next, prev) => {
    if (next > prev) {
      tipIndex.value = (tipIndex.value + 1) % studyTips.length
    }
  }
)

/**
 * Audit V-02: `w-18 h-18` does not exist in Tailwind, so the primary control
 * silently fell back to the base size and rendered 40px on mobile. Explicit
 * sizes keep it at a comfortable 64px / 80px at every breakpoint.
 */
const modeOptions = [
  { key: 'work', label: 'Deep', minutes: 25 },
  { key: 'quickWork', label: 'Quick', minutes: 15 },
  { key: 'shortBreak', label: 'Short', minutes: 5 },
  { key: 'longBreak', label: 'Long', minutes: 15 }
] as const

const taskPickerTriggerRef = ref<HTMLButtonElement | null>(null)
const taskPickerPopoverRef = ref<HTMLElement | null>(null)
const taskPickerStyle = ref<Record<string, string>>({})

const quickSwitchTasks = computed(() => {
  const priority = [...taskStore.doFirstTasks, ...taskStore.scheduleTasks]
  return priority.slice(0, 8)
})

function onTaskPickerBeforeToggle(event: Event) {
  const toggleEvent = event as ToggleEvent
  if (toggleEvent.newState !== 'open') return
  const trigger = taskPickerTriggerRef.value
  if (!trigger || typeof window === 'undefined') return
  const rect = trigger.getBoundingClientRect()
  const width = Math.min(340, window.innerWidth - 24)
  const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2))
  taskPickerStyle.value = {
    top: `${Math.round(rect.bottom + 8)}px`,
    left: `${Math.round(left)}px`,
    width: `${Math.round(width)}px`,
    right: 'auto',
    bottom: 'auto'
  }
}

function selectQuickTask(id: string, title: string) {
  focusStore.setFocusTask(id, title)
  const popoverEl = taskPickerPopoverRef.value as (HTMLElement & { hidePopover?: () => void }) | null
  try {
    popoverEl?.hidePopover?.()
  } catch {
    // Popover may already be closed.
  }
}

function selectMode(mode: typeof modeOptions[number]['key'], minutes: number) {
  focusStore.setMode(mode, minutes)
}

function handleToggleTimer() {
  if (focusStore.isRunning) {
    playToggleTimerSound(false)
    pauseAmbient()
    focusStore.pauseTimer()
  } else {
    playToggleTimerSound(true)
    // Trigger ambient playback synchronously inside the user tap gesture for Safari iOS
    if (ambientPreset.value !== 'off') {
      playAmbient().catch(() => {})
    }
    focusStore.startTimer()
  }
}

function handleSelectAmbient(preset: AmbientPreset) {
  setAmbientPreset(preset, true).catch(() => {})
}

function handleVolumeInput(event: Event) {
  const target = event.target as HTMLInputElement | null
  if (!target) return
  setAmbientVolume(Number.parseFloat(target.value))
}
</script>

<template>
  <div class="flex flex-col items-center justify-center pt-0 pb-2 sm:pb-4 relative w-full max-w-3xl md:max-w-4xl mx-auto px-2">
    <!-- Active Focus Task Header Banner -->
    <div class="mb-3 sm:mb-4 text-center w-full px-2 max-w-3xl mx-auto">
      <button
        ref="taskPickerTriggerRef"
        type="button"
        popovertarget="execute-task-picker"
        class="group inline-flex items-center justify-center gap-1.5 max-w-full px-3 py-1 rounded-xl hover:bg-surface-container-low transition-colors"
        title="Ganti task fokus"
      >
        <h1 class="text-xl sm:text-2xl md:text-3xl font-extrabold text-on-surface leading-snug break-words">
          {{ focusStore.activeTaskTitle || 'Pilih task fokus' }}
        </h1>
        <Icon name="material-symbols:expand-more" class="text-[22px] text-on-surface-variant group-hover:text-primary shrink-0" aria-hidden="true" />
      </button>

      <!-- Native Popover Quick Task Switcher -->
      <div
        id="execute-task-picker"
        ref="taskPickerPopoverRef"
        popover="auto"
        :style="taskPickerStyle"
        @beforetoggle="onTaskPickerBeforeToggle"
        class="m-0 fixed bg-surface-bright border border-surface-variant rounded-2xl shadow-2xl p-2 text-left text-on-surface zeroman-edge"
      >
        <div class="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant flex items-center justify-between">
          <span>Pilih Task Cepat</span>
          <NuxtLink to="/" class="text-primary hover:underline font-semibold normal-case">
            Buka Prep
          </NuxtLink>
        </div>

        <div v-if="quickSwitchTasks.length > 0" class="max-h-60 overflow-y-auto space-y-1">
          <button
            v-for="task in quickSwitchTasks"
            :key="task.id"
            type="button"
            @click="selectQuickTask(task.id, task.title)"
            class="w-full px-2.5 py-2 rounded-xl text-sm flex items-center justify-between gap-2 transition-colors text-left"
            :class="focusStore.activeTaskId === task.id
              ? 'bg-primary/10 text-primary font-semibold'
              : 'text-on-surface hover:bg-surface-container-low'"
          >
            <span class="truncate flex-1">{{ task.title }}</span>
            <span
              class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0"
              :class="task.quadrant === 'do-first' ? 'bg-error/10 text-error' : 'bg-primary/10 text-primary'"
            >
              {{ task.quadrant === 'do-first' ? 'Do First' : 'Later' }}
            </span>
          </button>
        </div>
        <div v-else class="px-2.5 py-3 text-xs text-outline text-center">
          Belum ada task di Do First / Schedule.
        </div>
      </div>
    </div>

    <!-- Duration Mode Switcher -->
    <div
      class="w-full max-w-sm sm:max-w-lg p-1.5 bg-surface-container-low rounded-2xl mb-4 border border-surface-variant zeroman-edge grid grid-cols-4 gap-1 shadow-sm"
      role="group"
      aria-label="Session length"
    >
      <button
        v-for="opt in modeOptions"
        :key="opt.key"
        @click="selectMode(opt.key, opt.minutes)"
        :aria-pressed="focusStore.mode === opt.key"
        class="min-h-11 py-2 px-1.5 rounded-xl text-sm font-semibold transition-all flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-center"
        :class="focusStore.mode === opt.key
          ? (opt.key === 'work' || opt.key === 'quickWork' ? 'bg-primary text-on-primary shadow-sm font-bold' : 'bg-secondary text-on-secondary shadow-sm font-bold')
          : (opt.key === 'work' || opt.key === 'quickWork' ? 'text-on-surface-variant hover:text-primary hover:bg-surface-container' : 'text-on-surface-variant hover:text-secondary hover:bg-surface-container')"
      >
        <span>{{ opt.label }}</span>
        <span class="text-xs opacity-80">({{ opt.minutes }}m)</span>
      </button>
    </div>

    <!-- Study Companion + Rank/Combo Pill + Cognitive Energy Dots -->
    <div class="w-full max-w-sm sm:max-w-lg mb-3 sm:mb-4 px-3 py-2 rounded-2xl bg-surface-container-low/90 border border-surface-variant/80 zeroman-edge flex items-center justify-between gap-2.5">
      <div class="flex items-center gap-2 min-w-0">
        <MiniFocusCompanion size="md" />
        <div class="flex flex-col items-start min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/12 border border-primary/25 text-[11px] font-bold text-primary">
              <Icon name="material-symbols:bolt" class="text-[12px]" aria-hidden="true" />
              <span>Lv.{{ level }} {{ rankTitle }}</span>
            </span>
            <span
              v-if="comboCount >= 2"
              class="inline-flex items-center px-2 py-0.5 rounded-full bg-status-online/15 border border-status-online/35 text-[11px] font-mono font-bold text-status-online"
            >
              x{{ comboMultiplier }}
            </span>
          </div>
          <span class="text-[11px] text-on-surface-variant mt-0.5 truncate">
            {{ focusStore.isRunning ? 'Flow aktif · jaga ritmemu' : 'Tap kucing atau tekan Play' }}
          </span>
        </div>
      </div>

      <!-- 4 Cognitive Energy Dots (progress toward Recharge) -->
      <div
        class="flex flex-col items-end shrink-0"
        :title="`Cognitive Energy ${focusStore.energyPoints}/${focusStore.maxEnergyPoints} menuju Recharge`"
        :aria-label="`Cognitive Energy ${focusStore.energyPoints} dari ${focusStore.maxEnergyPoints}`"
      >
        <div class="flex items-center gap-1.5">
          <span
            v-for="dot in focusStore.maxEnergyPoints"
            :key="dot"
            class="w-2.5 h-2.5 rounded-full transition-all duration-300"
            :class="dot <= focusStore.energyPoints
              ? (focusStore.energyPoints >= focusStore.maxEnergyPoints
                ? 'bg-status-online shadow-[0_0_8px_rgb(var(--color-status-online)/0.65)]'
                : 'bg-primary shadow-[0_0_6px_rgb(var(--color-primary)/0.5)]')
              : 'bg-surface-variant/80 border border-outline-variant/30'"
          />
        </div>
        <span class="text-[10px] font-mono text-on-surface-variant mt-1">
          {{ focusStore.energyPoints }}/{{ focusStore.maxEnergyPoints }} Recharge
        </span>
      </div>
    </div>

    <!-- Large SVG Circular Pomodoro Timer -->
    <div
      class="relative w-64 h-64 sm:w-72 sm:h-72 md:w-80 md:h-80 rounded-full flex items-center justify-center mb-5 sm:mb-7 transition-shadow"
      :class="{ 'timer-glow': focusStore.isRunning }"
    >
      <svg class="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 300 300">
        <!-- Background Track Circle (semantic theme token) -->
        <circle
          cx="150"
          cy="150"
          r="140"
          fill="none"
          stroke="rgb(var(--color-surface-variant))"
          stroke-width="12"
          class="opacity-55"
        />
        <!-- Animated Progress Arc Circle -->
        <circle
          cx="150"
          cy="150"
          r="140"
          fill="none"
          :stroke="strokeColor"
          stroke-width="12"
          stroke-linecap="round"
          class="timer-circle"
          :style="{ strokeDashoffset: `${strokeDashoffset}` }"
        />
      </svg>

      <div class="text-center z-10 relative flex flex-col items-center justify-center">
        <div class="text-display-lg font-bold text-primary tracking-tight font-mono text-5xl sm:text-6xl md:text-7xl" role="timer" aria-live="off" :aria-label="`Time remaining ${focusStore.formattedTime}`">
          {{ focusStore.formattedTime }}
        </div>
        <div class="flex items-center gap-1.5 mt-2">
          <button
            v-if="!focusStore.isRunning"
            type="button"
            @click="focusStore.adjustDurationMinutes(-5)"
            :disabled="focusStore.durationSeconds <= 5 * 60"
            class="w-7 h-7 rounded-full bg-surface-container-high border border-surface-variant/70 text-xs font-bold text-on-surface-variant hover:text-primary hover:border-primary/40 disabled:opacity-35 flex items-center justify-center transition-colors"
            title="Kurangi 5 menit"
            aria-label="Kurangi 5 menit"
          >
            -5
          </button>
          <div class="text-sm font-semibold px-3 py-1 rounded-full text-on-surface-variant bg-surface-container-high/80 border border-surface-variant/50 inline-block shadow-2xs">
            {{ modeLabel }}
          </div>
          <button
            v-if="!focusStore.isRunning"
            type="button"
            @click="focusStore.adjustDurationMinutes(5)"
            :disabled="focusStore.durationSeconds >= 90 * 60"
            class="w-7 h-7 rounded-full bg-surface-container-high border border-surface-variant/70 text-xs font-bold text-on-surface-variant hover:text-primary hover:border-primary/40 disabled:opacity-35 flex items-center justify-center transition-colors"
            title="Tambah 5 menit"
            aria-label="Tambah 5 menit"
          >
            +5
          </button>
        </div>
      </div>
    </div>

    <!-- Timer Controls & Picture-in-Picture trigger -->
    <div class="flex flex-col items-center gap-3.5 mb-4 sm:mb-8 z-10 w-full">
      <div class="flex items-center justify-center gap-3 sm:gap-4 flex-wrap">
        <!-- Complete Task & Close Mind Button (Logo/Icon only) -->
        <button
          @click="focusStore.openMentalClosure()"
          class="w-12 h-12 sm:w-14 sm:h-14 min-w-11 min-h-11 rounded-full border border-secondary/40 bg-secondary/10 text-secondary hover:bg-secondary hover:text-on-secondary transition-all shadow-sm active:scale-90 flex items-center justify-center group"
          title="Complete task and close the loop"
          aria-label="Complete task and close the loop"
        >
          <Icon name="material-symbols:check-circle-outline" class="text-[24px] sm:text-[28px] transition-transform group-hover:scale-110" aria-hidden="true" />
        </button>

        <!-- Reset / Stop Button -->
        <button
          @click="focusStore.stopTimer()"
          class="w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-surface-variant bg-surface-bright flex items-center justify-center text-on-surface-variant hover:border-primary hover:text-primary hover:bg-surface-container-low transition-all shadow-sm active:scale-90 group"
          title="Reset session"
          aria-label="Reset session"
        >
          <Icon name="material-symbols:stop" class="text-[24px] sm:text-[28px] transition-transform group-hover:scale-110" aria-hidden="true" />
        </button>

        <!-- Play / Pause Main Button -->
        <div class="relative">
          <button
            @click="handleToggleTimer"
            class="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-xl hover:shadow-2xl hover:opacity-95 transition-all active:scale-95 relative z-10 border-2 border-surface-bright group"
            :title="focusStore.isRunning ? 'Pause session' : 'Start session'"
            :aria-label="focusStore.isRunning ? 'Pause session' : 'Start session'"
          >
            <Icon :name="focusStore.isRunning ? 'material-symbols:pause' : 'material-symbols:play-arrow'" class="text-[32px] sm:text-[42px] transition-transform group-hover:scale-105" aria-hidden="true" />
          </button>
        </div>

        <!-- Skip Button -->
        <button
          @click="focusStore.skipTimer()"
          class="w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-surface-variant bg-surface-bright flex items-center justify-center text-on-surface-variant hover:border-primary hover:text-primary hover:bg-surface-container-low transition-all shadow-sm active:scale-90 group"
          title="Skip session"
          aria-label="Skip session"
        >
          <Icon name="material-symbols:skip-next" class="text-[24px] sm:text-[28px] transition-transform group-hover:scale-110" aria-hidden="true" />
        </button>

        <!-- Picture-in-Picture Button (Logo/Icon only) -->
        <button
          v-if="isSupported"
          @click="togglePiP()"
          class="w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-primary/30 bg-surface-bright text-primary hover:bg-primary/10 transition-all shadow-sm active:scale-90 flex items-center justify-center group"
          :class="{ 'bg-secondary text-on-secondary border-transparent hover:bg-secondary/90': pipWindow }"
          :title="pipWindow ? 'Close floating window' : 'Pop out floating window'"
          :aria-label="pipWindow ? 'Close floating window' : 'Pop out floating window'"
        >
          <Icon name="material-symbols:picture-in-picture-alt" class="text-[24px] sm:text-[28px] transition-transform group-hover:scale-110" aria-hidden="true" />
        </button>
      </div>

      <!-- 1-Tap Study Quote / Neuroscience Tip -->
      <button
        type="button"
        @click="cycleStudyTip"
        class="w-full max-w-sm sm:max-w-md px-3 py-2 rounded-xl bg-surface-container-low/70 border border-surface-variant/60 hover:border-primary/35 active:scale-[0.99] transition-all flex items-center gap-2 text-left group"
        title="Tap untuk tips belajar berikutnya"
      >
        <Icon name="material-symbols:psychology" class="text-[16px] text-primary shrink-0 group-hover:scale-110 transition-transform" aria-hidden="true" />
        <span class="text-xs text-on-surface-variant leading-snug flex-1">
          {{ activeStudyTip }}
        </span>
      </button>

      <!-- Ambient Focus Sound Bar (Procedural WAV loop + iOS Lock Screen Media Session) -->
      <div
        class="w-full max-w-sm sm:max-w-md px-3 py-2 rounded-2xl bg-surface-container-low border border-surface-variant zeroman-edge flex flex-col gap-2 transition-all"
        :class="{ 'focus-card-living': focusStore.isRunning || isAmbientPlaying }"
        role="region"
        aria-label="Ambient focus sound"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant shrink-0">
            <Icon
              name="material-symbols:headphones"
              class="text-[16px]"
              :class="isAmbientPlaying ? 'text-primary' : 'text-outline'"
              aria-hidden="true"
            />
            <span>Ambient</span>
          </span>

          <div class="flex items-center gap-1.5" role="group" aria-label="Ambient sound preset">
            <button
              v-for="preset in ambientPresets"
              :key="preset.id"
              type="button"
              @click="handleSelectAmbient(preset.id)"
              :aria-pressed="ambientPreset === preset.id"
              :title="preset.label"
              :aria-label="preset.label"
              class="w-9 h-9 rounded-lg flex items-center justify-center transition-colors shrink-0"
              :class="ambientPreset === preset.id
                ? 'bg-primary text-on-primary shadow-2xs'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'"
            >
              <Icon :name="preset.icon" class="text-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div v-if="ambientPreset !== 'off'" class="flex items-center gap-2 pt-1 border-t border-surface-variant/70">
          <Icon name="material-symbols:volume-down" class="text-[15px] text-outline shrink-0" aria-hidden="true" />
          <input
            type="range"
            min="0.05"
            max="1"
            step="0.05"
            :value="ambientVolume"
            @input="handleVolumeInput"
            aria-label="Ambient sound volume"
            class="w-full h-1.5 accent-primary cursor-pointer"
          />
          <span class="text-[11px] font-mono text-on-surface-variant w-8 text-right shrink-0">
            {{ Math.round(ambientVolume * 100) }}%
          </span>
        </div>
      </div>

      <!-- Mobile Distraction Dump Trigger -->
      <button
        type="button"
        @click="focusStore.toggleDistractionDump()"
        class="md:hidden w-full max-w-sm inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-surface-bright border border-surface-variant zeroman-edge text-xs font-semibold text-on-surface hover:border-primary/40 active:scale-[0.98] transition-all shadow-2xs"
      >
        <Icon name="material-symbols:add-circle-outline" class="text-[17px] text-primary" aria-hidden="true" />
        <span>Distraction Dump</span>
      </button>
    </div>

    <!-- Floating Distraction Dump Trigger (Desktop Only) -->
    <div class="hidden md:flex fixed bottom-8 right-8 z-20">
      <button
        @click="focusStore.toggleDistractionDump()"
        class="flex items-center gap-3 px-5 py-3 bg-surface-bright rounded-full shadow-lg border border-surface-variant zeroman-edge hover:border-primary/40 hover:bg-surface transition-all group"
      >
        <div class="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-on-primary transition-colors">
          <Icon name="material-symbols:add" class="text-[18px]" aria-hidden="true" />
        </div>
        <span class="text-sm font-bold text-on-surface">Distraction Dump</span>
      </button>
    </div>
  </div>
</template>
