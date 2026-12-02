<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import { useFocusStore } from '~/stores/useFocusStore'
import { useCatCompanion } from '~/composables/useCatCompanion'
import AppToast from '~/components/ui/AppToast.vue'
import AppTaskDetailModal from '~/components/ui/AppTaskDetailModal.vue'
import MobilePrioritySwipeModal from '~/components/features/prep/MobilePrioritySwipeModal.vue'

const FocusCatCompanion = defineAsyncComponent(
  () => import('~/components/features/companion/FocusCatCompanion.vue')
)

const route = useRoute()
const focusStore = useFocusStore()
const { settings: companionSettings } = useCatCompanion()
useRealtimeSync()

const isAuthRoute = computed(() => route.path === '/login' || route.path === '/register')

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
