<script setup lang="ts">
import type { FocusMode } from '~/types/focus'
import { useMicroDelight } from '~/composables/useMicroDelight'

interface Props {
  mode: FocusMode
  durationSeconds: number
  studyIntent: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'select-preset', mode: FocusMode, minutes: number): void
  (e: 'toggle-intent', intent: string): void
}>()

const { playAddSound } = useMicroDelight()

interface StudyPreset {
  id: string
  mode: FocusMode
  minutes: number
  durationLabel: string
  methodLabel: string
  ariaLabel: string
}

const studyPresets: readonly StudyPreset[] = [
  { id: 'pomodoro', mode: 'work', minutes: 25, durationLabel: '25m', methodLabel: 'Pomodoro', ariaLabel: 'Pomodoro 25 menit' },
  { id: 'sprint', mode: 'quickWork', minutes: 15, durationLabel: '15m', methodLabel: 'Sprint', ariaLabel: 'Sprint 15 menit' },
  { id: 'deep', mode: 'work', minutes: 50, durationLabel: '50m', methodLabel: 'Deep Study', ariaLabel: 'Deep Study 50 menit' },
  { id: 'break', mode: 'shortBreak', minutes: 5, durationLabel: '5m', methodLabel: 'Break', ariaLabel: 'Break 5 menit' }
]

const studyIntents = ['Baca', 'Latihan', 'Coding', 'Rangkum'] as const

function isPresetActive(preset: StudyPreset): boolean {
  return props.mode === preset.mode && Math.round(props.durationSeconds / 60) === preset.minutes
}

function handleSelectPreset(preset: StudyPreset) {
  playAddSound()
  emit('select-preset', preset.mode, preset.minutes)
}

function handleToggleIntent(intent: string) {
  playAddSound()
  emit('toggle-intent', props.studyIntent === intent ? '' : intent)
}
</script>

<template>
  <div class="mt-2.5 space-y-1.5">
    <!-- 4 Study Method Presets (1-tap) -->
    <div
      class="grid grid-cols-4 gap-1"
      role="group"
      aria-label="Study method presets"
    >
      <button
        v-for="preset in studyPresets"
        :key="preset.id"
        type="button"
        @click="handleSelectPreset(preset)"
        :aria-pressed="isPresetActive(preset)"
        :aria-label="preset.ariaLabel"
        :title="preset.ariaLabel"
        class="px-1.5 py-1.5 rounded-xl border text-center transition-all active:scale-95 flex flex-col items-center justify-center leading-tight cursor-pointer"
        :class="isPresetActive(preset)
          ? (preset.mode === 'shortBreak'
            ? 'bg-status-online-surface border-status-online/45 text-status-online shadow-xs'
            : 'bg-primary/15 border-primary/50 text-primary shadow-xs')
          : 'bg-surface-container/60 border-surface-variant/70 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'"
      >
        <span class="font-mono text-[11px] font-extrabold tracking-tight">{{ preset.durationLabel }}</span>
        <span class="text-[9px] font-semibold opacity-80 truncate max-w-full">{{ preset.methodLabel }}</span>
      </button>
    </div>

    <!-- 1-Line Optional Study Intent Chips -->
    <div
      class="flex items-center gap-1.5 overflow-x-auto pt-0.5 touch-pan-x"
      role="group"
      aria-label="Study intent"
    >
      <span class="text-[10px] font-bold uppercase tracking-wider text-outline shrink-0">
        Fokus:
      </span>
      <button
        v-for="intent in studyIntents"
        :key="intent"
        type="button"
        @click="handleToggleIntent(intent)"
        :aria-pressed="props.studyIntent === intent"
        class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all active:scale-95 shrink-0 inline-flex items-center gap-1 cursor-pointer"
        :class="props.studyIntent === intent
          ? 'bg-primary/15 border-primary/55 text-primary'
          : 'bg-transparent border-surface-variant/80 text-on-surface-variant hover:text-on-surface hover:border-outline/60'"
      >
        <span
          v-if="props.studyIntent === intent"
          class="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
          aria-hidden="true"
        />
        <span>{{ intent }}</span>
      </button>
    </div>
  </div>
</template>
