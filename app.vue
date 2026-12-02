<script setup lang="ts">
import { defineAsyncComponent, watch } from 'vue'
import { useFocusStore } from '~/stores/useFocusStore'
import { useTaskStore } from '~/stores/useTaskStore'
import { useCatCompanion } from '~/composables/useCatCompanion'
import { useDeviceIntegrations } from '~/composables/useDeviceIntegrations'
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
useRealtimeSync()

const isAuthRoute = computed(() => route.path === '/login' || route.path === '/register')

if (import.meta.client) {
  // Keep screen awake during active focus/break timer (iOS 16.4+ & Chromium)
  watch(
    () => focusStore.isRunning,
    (running) => {
      if (running) {
        acquireWakeLock().catch(() => {})
      } else {
        releaseWakeLock().catch(() => {})
      }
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
