<script setup lang="ts">
import { defineAsyncComponent, watch } from 'vue'
import { useFocusStore } from '~/stores/useFocusStore'
import { useTaskStore } from '~/stores/useTaskStore'
import { useCatCompanion } from '~/composables/useCatCompanion'
import { useDeviceIntegrations } from '~/composables/useDeviceIntegrations'
import { useAmbientAudio } from '~/composables/useAmbientAudio'
import AppToast from '~/components/ui/AppToast.vue'
import AppTaskDetailModal from '~/components/ui/AppTaskDetailModal.vue'
import MobilePrioritySwipeModal from '~/components/features/prep/MobilePrioritySwipeModal.vue'

const FocusCatCompanion = defineAsyncComponent(
  () => import('~/components/features/companion/FocusCatCompanion.vue')
)

const route = useRoute()
const focusStore = useFocusStore()
const taskStore = useTaskStore()
const { settings: companionSettings } = useCatCompanion()
const { acquireWakeLock, releaseWakeLock, syncAppBadge } = useDeviceIntegrations()
const {
  selectedPreset: ambientPreset,
  play: playAmbient,
  pause: pauseAmbient,
  configureMediaSession
} = useAmbientAudio()
useRealtimeSync()

const isAuthRoute = computed(() => route.path === '/login' || route.path === '/register')

if (import.meta.client) {
  // Keep screen awake & sync ambient audio during active focus/break timer
  watch(
    () => focusStore.isRunning,
    (running) => {
      if (running) {
        acquireWakeLock().catch(() => {})
        if (ambientPreset.value !== 'off') {
          playAmbient().catch(() => {})
        }
      } else {
        releaseWakeLock().catch(() => {})
        pauseAmbient()
      }
    },
    { immediate: true }
  )

  // Keep iOS/Android Lock Screen Media Session metadata & controls in sync with Focus Timer
  watch(
    [
      () => focusStore.activeTaskTitle,
      () => focusStore.mode,
      () => focusStore.durationSeconds,
      () => focusStore.elapsedSeconds,
      () => ambientPreset.value
    ],
    ([title, mode, durationSeconds, elapsedSeconds]) => {
      const modeLabel = mode === 'work'
        ? 'Deep work'
        : mode === 'quickWork'
          ? 'Quick work'
          : mode === 'shortBreak'
            ? 'Short break'
            : 'Long break'

      configureMediaSession(
        {
          title: title || 'Focus Session',
          artist: modeLabel,
          album: 'NeuralFlow',
          durationSeconds,
          elapsedSeconds
        },
        {
          onPlay: () => {
            if (!focusStore.isRunning) {
              focusStore.startTimer()
            }
          },
          onPause: () => {
            if (focusStore.isRunning) {
              focusStore.pauseTimer()
            }
          },
          onStop: () => {
            if (focusStore.isRunning) {
              focusStore.stopTimer()
            }
          }
        }
      )
    },
    { immediate: true }
  )

  // Mirror pending "Do First" count on the installed iOS/desktop PWA Home Screen icon
  watch(
    () => taskStore.doFirstTasks.length,
    (count) => {
      syncAppBadge(isAuthRoute.value ? 0 : count).catch(() => {})
    },
    { immediate: true }
  )
}

const tabTitle = computed(() => {
  const taskTitle = focusStore.activeTaskTitle.trim()

  if (focusStore.mode === 'work') {
    if (focusStore.isRunning) {
      return `⏳ ${focusStore.formattedTime} - ${taskTitle || 'No task'}`
    } else if (focusStore.elapsedSeconds > 0) {
      return `⏸️ ${focusStore.formattedTime} - ${taskTitle || 'No task'}`
    } else {
      return taskTitle ? `🎯 ${taskTitle} - NeuralFlow` : 'NeuralFlow'
    }
  } else if (focusStore.mode === 'shortBreak' || focusStore.mode === 'longBreak') {
    if (focusStore.isRunning) {
      return `☕ ${focusStore.formattedTime} - Break Time`
    } else {
      return `☕ Break Time - NeuralFlow`
    }
  }

  return 'NeuralFlow - Healing Brain'
})

useHead({
  title: tabTitle
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <AppToast />
  <AppTaskDetailModal />
  <MobilePrioritySwipeModal />
  <FocusCatCompanion v-if="companionSettings.enabled && !isAuthRoute" />
</template>
