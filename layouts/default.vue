<script setup lang="ts">
import AppHeader from '~/components/common/AppHeader.vue'
import DistractionDumpModal from '~/components/features/focus/DistractionDumpModal.vue'
import MentalClosureModal from '~/components/features/focus/MentalClosureModal.vue'
import StickyFocusHeader from '~/components/common/StickyFocusHeader.vue'
import { useFocusStore } from '~/stores/useFocusStore'

const focusStore = useFocusStore()
const route = useRoute()

function handleGlobalKeydown(e: KeyboardEvent) {
  // Shortcut: Alt + D OR Ctrl/Cmd + K
  const isAltD = e.altKey && (e.key.toLowerCase() === 'd' || e.code === 'KeyD')
  const isCtrlK = (e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.code === 'KeyK')

  if (isAltD || isCtrlK) {
    e.preventDefault()
    focusStore.openDistractionDump()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
  if (route.query.action === 'instant-dump' || route.query.dump === 'true') {
    focusStore.openDistractionDump()
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
})
</script>

<template>
  <div class="bg-background text-on-background min-h-[100dvh] flex flex-col">
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-primary focus:text-on-primary focus:font-semibold focus:shadow-xl"
    >
      Skip to main content
    </a>

    <div class="flex-1 flex flex-col min-h-[100dvh] overflow-hidden relative">
      <!-- Sticky Top Header Container -->
      <div class="sticky top-0 z-30 w-full shrink-0">
        <StickyFocusHeader />
        <AppHeader />
      </div>
      <main
        id="main-content"
        tabindex="-1"
        class="flex-1 overflow-y-auto px-3.5 pt-4 pb-24 sm:px-6 md:pt-6 md:pb-12 bg-background focus:outline-none"
      >
        <div class="w-full max-w-5xl mx-auto">
          <slot />
        </div>
      </main>

      <!-- Distraction Dump Floating Action Button (FAB) on Mobile -->
      <button
        @click="focusStore.openDistractionDump()"
        class="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-4 z-30 md:hidden w-12 h-12 rounded-full bg-primary text-on-primary shadow-xl flex items-center justify-center active:scale-95 transition-all border-2 border-surface-bright"
        aria-label="Capture a distraction"
      >
        <Icon name="material-symbols:edit-note" class="text-[24px]" aria-hidden="true" />
      </button>
    </div>

    <!-- Global Distraction Dump Modal / Bottom Sheet -->
    <DistractionDumpModal />
    <!-- Global Mental Closure Modal -->
    <MentalClosureModal />
  </div>
</template>
