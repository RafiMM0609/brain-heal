<script setup lang="ts">
import PriorityEngineMatrix from '~/components/features/prep/PriorityEngineMatrix.vue'
import WelcomeLanding from '~/components/features/onboarding/WelcomeLanding.vue'
import { useAuthStore } from '~/stores/useAuthStore'
import { useTaskStore } from '~/stores/useTaskStore'

const authStore = useAuthStore()
const taskStore = useTaskStore()

const showWelcome = computed(() => authStore.isResolved && !authStore.user)
const showMatrix = computed(() => Boolean(authStore.user) || (!authStore.isResolved && taskStore.tasks.length > 0))
</script>

<template>
  <div class="w-full max-w-3xl mx-auto">
    <WelcomeLanding v-if="showWelcome" />
    <PriorityEngineMatrix v-else-if="showMatrix" />
    <div v-else class="py-16 flex flex-col items-center justify-center gap-3 text-on-surface-variant">
      <img src="/favicon.svg" alt="NeuralFlow" width="40" height="40" class="w-10 h-10 rounded-xl animate-pulse" />
      <span class="text-xs font-medium">Memuat ruang kerja...</span>
    </div>
  </div>
</template>
