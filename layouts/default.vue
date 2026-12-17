<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import AppHeader from '~/components/common/AppHeader.vue'
import AmbientLivingCanvas from '~/components/common/AmbientLivingCanvas.vue'
import { useFocusStore } from '~/stores/useFocusStore'
import { useTaskStore } from '~/stores/useTaskStore'
import { useDistractionStore } from '~/stores/useDistractionStore'
import { useShareStore } from '~/stores/useShareStore'
import { useAuthStore } from '~/stores/useAuthStore'

const DistractionDumpModal = defineAsyncComponent(
  () => import('~/components/features/focus/DistractionDumpModal.vue')
)
const MentalClosureModal = defineAsyncComponent(
  () => import('~/components/features/focus/MentalClosureModal.vue')
)

const focusStore = useFocusStore()
const taskStore = useTaskStore()
const distractionStore = useDistractionStore()
const authStore = useAuthStore()
const route = useRoute()

const isWelcomeScreen = computed(() => route.path === '/' && authStore.isResolved && !authStore.user)

const hasOpenedClosure = ref(false)
watch(
  () => focusStore.isMentalClosureOpen,
  (open) => {
    if (open) hasOpenedClosure.value = true
  }
)

const mainScrollRef = ref<HTMLElement | null>(null)
const pullDistance = ref(0)
const isRefreshing = ref(false)
let pullStartY: number | null = null
const PULL_THRESHOLD = 64
const PULL_MAX = 96

const mobileNavItems = [
  { label: 'Flow', to: '/', icon: 'material-symbols:bolt' },
  { label: 'Share', to: '/share', icon: 'material-symbols:content-paste-go' }
] as const

function isMobileNavActive(path: string): boolean {
  if (path === '/') return route.path === '/' || route.path.startsWith('/execute') || route.path.startsWith('/recovery')
  return route.path.startsWith(path)
}

function onMainTouchStart(e: TouchEvent) {
  if (isRefreshing.value || e.touches.length !== 1) return
  const el = mainScrollRef.value
  if (!el || el.scrollTop > 0) return
  pullStartY = e.touches[0].clientY
}

function onMainTouchMove(e: TouchEvent) {
  if (pullStartY === null || isRefreshing.value || e.touches.length !== 1) return
  const el = mainScrollRef.value
  if (!el || el.scrollTop > 0) {
    pullStartY = null
    pullDistance.value = 0
    return
  }
  const dy = e.touches[0].clientY - pullStartY
  if (dy > 8) {
    pullDistance.value = Math.min(PULL_MAX, Math.round((dy - 8) * 0.55))
  } else {
    pullDistance.value = 0
  }
}

async function onMainTouchEnd() {
  if (pullStartY === null) return
  pullStartY = null

  if (pullDistance.value >= PULL_THRESHOLD && !isRefreshing.value) {
    isRefreshing.value = true
    pullDistance.value = 44
    try {
      const jobs: Array<Promise<unknown>> = [
        taskStore.fetchTasks(),
        focusStore.fetchSession(),
        distractionStore.fetchDistractions()
      ]
      if (route.path.startsWith('/share')) {
        jobs.push(useShareStore().fetchItems())
      }
      await Promise.allSettled(jobs)
    } finally {
      isRefreshing.value = false
      pullDistance.value = 0
    }
  } else {
    pullDistance.value = 0
  }
}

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
      <!-- Lightweight 30fps Zeroman Ambient Living Canvas -->
      <AmbientLivingCanvas />

      <!-- Sticky Top Header Container -->
      <div class="sticky top-0 z-30 w-full shrink-0">
        <AppHeader />
      </div>

      <main
        id="main-content"
        ref="mainScrollRef"
        tabindex="-1"
        @touchstart.passive="onMainTouchStart"
        @touchmove.passive="onMainTouchMove"
        @touchend="onMainTouchEnd"
        @touchcancel="onMainTouchEnd"
        class="relative z-10 flex-1 overflow-y-auto px-3.5 pt-3.5 pb-36 sm:px-6 md:pt-6 md:pb-12 bg-transparent focus:outline-none"
      >
        <!-- Pull-to-Refresh Indicator (Standalone iOS/Android PWA) -->
        <div
          v-if="pullDistance > 0 || isRefreshing"
          class="md:hidden flex items-center justify-center gap-1.5 text-xs font-semibold text-primary overflow-hidden transition-all duration-150"
          :style="{ height: `${pullDistance}px`, marginBottom: pullDistance > 12 ? '8px' : '0px' }"
          aria-live="polite"
        >
          <Icon
            name="material-symbols:refresh"
            class="text-[16px]"
            :class="{ 'animate-spin': isRefreshing }"
            aria-hidden="true"
          />
          <span>
            {{ isRefreshing ? 'Menyinkronkan...' : (pullDistance >= PULL_THRESHOLD ? 'Lepas untuk sync' : 'Tarik untuk sync') }}
          </span>
        </div>

        <div class="w-full max-w-5xl mx-auto">
          <slot />
        </div>
      </main>

      <!-- Mobile Bottom Tab Bar (Clean 2-Tab Navigation: Flow & Share) -->
      <nav
        v-if="!isWelcomeScreen"
        aria-label="Mobile Navigation"
        class="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 border-t border-surface-variant px-3 pt-1.5 pb-[calc(0.4rem+env(safe-area-inset-bottom,0px))]"
      >
        <div class="grid grid-cols-2 gap-2 max-w-md mx-auto">
          <NuxtLink
            v-for="item in mobileNavItems"
            :key="item.to"
            :to="item.to"
            :data-tour="item.to === '/share' ? 'nav-share' : 'nav-flow'"
            class="relative flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-colors select-none"
            :class="isMobileNavActive(item.to)
              ? 'text-on-surface bg-surface-container-high'
              : 'text-on-surface-variant active:bg-surface-container-low'"
          >
            <div class="relative flex items-center justify-center">
              <Icon :name="item.icon" class="text-[19px]" aria-hidden="true" />
              <span
                v-if="item.to === '/' && focusStore.isRunning"
                class="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full bg-status-online animate-pulse"
                aria-hidden="true"
              />
            </div>
            <span>{{ item.label }}</span>
          </NuxtLink>
        </div>
      </nav>
    </div>

    <!-- Global Distraction Dump Modal / Bottom Sheet (lazy-loaded on demand) -->
    <DistractionDumpModal v-if="focusStore.isDistractionDumpOpen" />
    <!-- Global Mental Closure Modal (lazy-loaded on first open) -->
    <MentalClosureModal v-if="hasOpenedClosure" />
  </div>
</template>
