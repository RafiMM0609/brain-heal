<script setup lang="ts">
import { useFocusStore } from '~/stores/useFocusStore'
import { useTaskStore } from '~/stores/useTaskStore'
import { useAmbientAudio } from '~/composables/useAmbientAudio'
import { useMicroDelight } from '~/composables/useMicroDelight'
import { useStudyProgression } from '~/composables/useStudyProgression'
import MiniFocusCompanion from '~/components/features/focus/MiniFocusCompanion.vue'
import StudyPresetPicker from '~/components/features/focus/StudyPresetPicker.vue'

const focusStore = useFocusStore()
const taskStore = useTaskStore()
const { playToggleTimerSound } = useMicroDelight()
const {
  level,
  rankTitle,
  comboCount,
  comboMultiplier,
  lastLevelUp,
  dismissLevelUp
} = useStudyProgression()
const {
  selectedPreset: ambientPreset,
  play: playAmbient,
  pause: pauseAmbient
} = useAmbientAudio()

const isIdle = computed(() => !focusStore.isRunning && focusStore.elapsedSeconds === 0)

const isBreakMode = computed(() =>
  focusStore.mode === 'shortBreak' || focusStore.mode === 'longBreak'
)

const statusLabel = computed(() => {
  if (focusStore.isRunning) {
    return isBreakMode.value ? 'Break' : 'Focusing'
  }
  if (focusStore.elapsedSeconds > 0) {
    return 'Paused'
  }
  return isBreakMode.value ? 'Break Ready' : 'Ready'
})

let levelUpDismissTimer: ReturnType<typeof setTimeout> | null = null

watch(lastLevelUp, (val) => {
  if (levelUpDismissTimer) {
    clearTimeout(levelUpDismissTimer)
    levelUpDismissTimer = null
  }
  if (val) {
    levelUpDismissTimer = setTimeout(() => {
      dismissLevelUp()
      levelUpDismissTimer = null
    }, 7000)
  }
}, { immediate: true })

onUnmounted(() => {
  if (levelUpDismissTimer) {
    clearTimeout(levelUpDismissTimer)
    levelUpDismissTimer = null
  }
})

const taskPickerTriggerRef = ref<HTMLButtonElement | null>(null)
const taskPickerPopoverRef = ref<HTMLElement | null>(null)
const taskPickerStyle = ref<Record<string, string>>({})

const quickSwitchTasks = computed(() =>
  [...taskStore.doFirstTasks, ...taskStore.scheduleTasks].slice(0, 8)
)

function onTaskPickerBeforeToggle(event: Event) {
  const toggleEvent = event as ToggleEvent
  if (toggleEvent.newState !== 'open') return
  const trigger = taskPickerTriggerRef.value
  if (!trigger || typeof window === 'undefined') return
  const rect = trigger.getBoundingClientRect()
  const width = Math.min(340, window.innerWidth - 24)
  const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left))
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
  const el = taskPickerPopoverRef.value as (HTMLElement & { hidePopover?: () => void }) | null
  try {
    el?.hidePopover?.()
  } catch {
    // Popover may already be closed.
  }
}

function handleTogglePlay() {
  if (focusStore.isRunning) {
    playToggleTimerSound(false)
    pauseAmbient()
    focusStore.pauseTimer()
  } else {
    playToggleTimerSound(true)
    // Auto-select top Do First task if none selected yet
    if (!focusStore.activeTaskId && taskStore.doFirstTasks.length > 0) {
      const top = taskStore.doFirstTasks[0]
      focusStore.setFocusTask(top.id, top.title)
    }
    if (ambientPreset.value !== 'off') {
      playAmbient().catch(() => {})
    }
    focusStore.startTimer()
  }
}
</script>

<template>
  <section
    data-tour="inline-focus"
    aria-label="Focus timer"
    class="zeroman-edge relative overflow-hidden rounded-2xl bg-surface-container-low border border-surface-variant p-3.5 sm:p-4 transition-all duration-300"
    :class="{ 'focus-card-living': focusStore.isRunning }"
  >
    <!-- Sleek 1-Line Level Up Celebration Banner (tap to dismiss) -->
    <Transition name="banner-pop">
      <button
        v-if="lastLevelUp"
        type="button"
        @click="dismissLevelUp()"
        class="w-full mb-2.5 px-2.5 py-1.5 rounded-xl bg-status-online-surface border border-status-online/45 text-status-online flex items-center justify-between gap-2 text-xs font-bold transition-all active:scale-95 cursor-pointer text-left"
        aria-label="Dismiss level up celebration"
      >
        <span class="inline-flex items-center gap-1.5 min-w-0 truncate">
          <Icon name="material-symbols:bolt" class="text-[15px] shrink-0" aria-hidden="true" />
          <span class="truncate">Level Up! Lv.{{ lastLevelUp.level }} {{ lastLevelUp.title }}</span>
        </span>
        <Icon name="material-symbols:close" class="text-[14px] opacity-75 shrink-0" aria-hidden="true" />
      </button>
    </Transition>

    <!-- Top Row: Mini Buddy + Status / Intent / Rank / Combo & Utility Controls -->
    <div class="flex items-center justify-between gap-2 mb-2.5">
      <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
        <MiniFocusCompanion />

        <!-- Live Status Pill (shows optional Study Intent tag while focusing/paused) -->
        <span
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider shrink-0"
          :class="focusStore.isRunning
            ? 'bg-status-online-surface text-status-online'
            : 'bg-surface-container-high text-on-surface-variant'"
        >
          <span
            class="w-1.5 h-1.5 rounded-full shrink-0"
            :class="focusStore.isRunning ? 'bg-status-online animate-pulse' : 'bg-outline'"
            aria-hidden="true"
          />
          <span>{{ statusLabel }}</span>
          <template v-if="focusStore.studyIntent && !isBreakMode && !isIdle">
            <span class="opacity-50" aria-hidden="true">·</span>
            <span class="text-primary normal-case tracking-normal">{{ focusStore.studyIntent }}</span>
          </template>
        </span>

        <!-- Subtle Scholar Rank Indicator -->
        <span
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 border border-primary/25 text-primary text-[11px] font-bold tracking-tight shrink-0"
          :title="`Lv.${level} · ${rankTitle}`"
        >
          <span>Lv.{{ level }}</span>
          <span class="hidden sm:inline opacity-80 font-semibold">· {{ rankTitle }}</span>
        </span>

        <!-- Crisp Live Combo Multiplier Pill -->
        <span
          v-if="comboCount >= 2"
          class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-tertiary/15 border border-tertiary/40 text-tertiary text-[11px] font-mono font-extrabold tracking-tight shrink-0"
          :title="`Combo ${comboCount} beruntun (x${comboMultiplier} XP)`"
        >
          <Icon name="material-symbols:bolt" class="text-[12px]" aria-hidden="true" />
          <span>x{{ comboMultiplier }}</span>
        </span>
      </div>

      <!-- Subtle Right Utility Controls -->
      <div class="flex items-center gap-1 shrink-0">
        <button
          v-if="focusStore.isRunning || focusStore.elapsedSeconds > 0 || focusStore.activeTaskTitle"
          type="button"
          @click="focusStore.openMentalClosure()"
          class="w-7 h-7 rounded-lg text-status-online hover:bg-status-online-surface flex items-center justify-center transition-colors"
          title="Selesaikan task aktif"
          aria-label="Selesaikan task aktif"
        >
          <Icon name="material-symbols:check-circle-outline" class="text-[18px]" aria-hidden="true" />
        </button>

        <button
          v-if="focusStore.elapsedSeconds > 0"
          type="button"
          @click="focusStore.stopTimer()"
          class="w-7 h-7 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high flex items-center justify-center transition-colors"
          title="Reset timer"
          aria-label="Reset timer"
        >
          <Icon name="material-symbols:stop" class="text-[18px]" aria-hidden="true" />
        </button>

        <NuxtLink
          to="/execute"
          class="w-7 h-7 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high flex items-center justify-center transition-colors"
          title="Buka Fullscreen Focus & Ambient"
          aria-label="Buka Fullscreen Focus"
        >
          <Icon name="material-symbols:open-in-new" class="text-[16px]" aria-hidden="true" />
        </NuxtLink>
      </div>
    </div>

    <!-- Main Row: Crisp Mono Timer + High-Contrast Play/Pause CTA -->
    <div class="flex items-center justify-between gap-3">
      <div class="flex items-baseline gap-2 min-w-0">
        <span
          class="font-mono text-3xl sm:text-4xl font-extrabold tracking-tight text-on-surface leading-none"
          role="timer"
          aria-live="off"
        >
          {{ focusStore.formattedTime }}
        </span>
        <div v-if="!focusStore.isRunning" class="inline-flex items-center gap-0.5">
          <button
            type="button"
            @click="focusStore.adjustDurationMinutes(-5)"
            :disabled="focusStore.durationSeconds <= 5 * 60"
            class="px-1.5 py-0.5 rounded text-[11px] font-mono font-bold text-outline hover:text-on-surface hover:bg-surface-container-high disabled:opacity-30 transition-colors"
            title="Kurangi 5 menit"
          >
            -5
          </button>
          <button
            type="button"
            @click="focusStore.adjustDurationMinutes(5)"
            :disabled="focusStore.durationSeconds >= 90 * 60"
            class="px-1.5 py-0.5 rounded text-[11px] font-mono font-bold text-outline hover:text-on-surface hover:bg-surface-container-high disabled:opacity-30 transition-colors"
            title="Tambah 5 menit"
          >
            +5
          </button>
        </div>
      </div>

      <button
        type="button"
        @click="handleTogglePlay"
        class="min-h-10 px-4 py-2 rounded-xl bg-on-surface text-background font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 hover:opacity-90 active:scale-95 transition-all shadow-xs shrink-0"
        :aria-label="focusStore.isRunning ? 'Pause session' : 'Start session'"
      >
        <Icon
          :name="focusStore.isRunning ? 'material-symbols:pause' : 'material-symbols:play-arrow'"
          class="text-[18px]"
          aria-hidden="true"
        />
        <span>{{ focusStore.isRunning ? 'Pause' : 'Start' }}</span>
      </button>
    </div>

    <!-- Idle Study Presets & 1-Tap Study Intent Chips -->
    <StudyPresetPicker
      v-if="isIdle"
      :mode="focusStore.mode"
      :durationSeconds="focusStore.durationSeconds"
      :studyIntent="focusStore.studyIntent"
      @select-preset="(mode, minutes) => focusStore.setMode(mode, minutes)"
      @toggle-intent="focusStore.setStudyIntent"
    />

    <!-- Active Task Row (Clickable Popover Quick Switcher) -->
    <div class="mt-2.5 pt-2 border-t border-surface-variant/60 flex items-center justify-between gap-2">
      <button
        ref="taskPickerTriggerRef"
        type="button"
        popovertarget="inline-focus-task-picker"
        class="flex items-center gap-1.5 min-w-0 flex-1 text-left group py-0.5 rounded-md"
        title="Pilih atau ganti task fokus"
      >
        <Icon
          name="material-symbols:bolt"
          class="text-[15px] shrink-0"
          :class="focusStore.activeTaskTitle ? 'text-primary' : 'text-outline'"
          aria-hidden="true"
        />
        <span
          class="text-xs sm:text-sm truncate flex-1"
          :class="focusStore.activeTaskTitle ? 'font-medium text-on-surface' : 'text-outline'"
        >
          {{ focusStore.activeTaskTitle || 'Pilih task atau tap ▶ di daftar bawah' }}
        </span>
        <Icon
          name="material-symbols:expand-more"
          class="text-[16px] text-outline group-hover:text-on-surface shrink-0"
          aria-hidden="true"
        />
      </button>

      <div
        id="inline-focus-task-picker"
        ref="taskPickerPopoverRef"
        popover="auto"
        :style="taskPickerStyle"
        @beforetoggle="onTaskPickerBeforeToggle"
        class="m-0 fixed bg-surface-bright border border-surface-variant rounded-2xl shadow-2xl p-2 text-left text-on-surface"
      >
        <div class="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
          Pilih Task Fokus
        </div>
        <div v-if="quickSwitchTasks.length > 0" class="max-h-60 overflow-y-auto space-y-0.5">
          <button
            v-for="task in quickSwitchTasks"
            :key="task.id"
            type="button"
            @click="selectQuickTask(task.id, task.title)"
            class="w-full px-2.5 py-2 rounded-xl text-sm flex items-center justify-between gap-2 transition-colors text-left"
            :class="focusStore.activeTaskId === task.id
              ? 'bg-surface-container-high text-on-surface font-semibold'
              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'"
          >
            <span class="truncate flex-1">{{ task.title }}</span>
            <span
              class="w-2 h-2 rounded-full shrink-0"
              :class="task.quadrant === 'do-first' ? 'bg-error' : 'bg-primary'"
              aria-hidden="true"
            />
          </button>
        </div>
        <div v-else class="px-2.5 py-3 text-xs text-outline text-center">
          Belum ada task di Today / Schedule.
        </div>
      </div>
    </div>

    <!-- Subtle 2px Progress Bar -->
    <div
      v-if="focusStore.progressPercent > 0"
      class="absolute inset-x-0 bottom-0 h-[2px] bg-surface-variant/40"
      aria-hidden="true"
    >
      <div
        class="h-full bg-status-online transition-all duration-500"
        :style="{ width: `${focusStore.progressPercent}%` }"
      />
    </div>
  </section>
</template>

<style scoped>
.banner-pop-enter-active,
.banner-pop-leave-active {
  transition: opacity 0.2s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.banner-pop-enter-from,
.banner-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
