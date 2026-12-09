<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import AppHeader from '~/components/common/AppHeader.vue'
import StickyFocusHeader from '~/components/common/StickyFocusHeader.vue'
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
  { label: 'Prep', to: '/', icon: 'material-symbols:grid-view' },
  { label: 'Execute', to: '/execute', icon: 'material-symbols:bolt' },
  { label: 'Recovery', to: '/recovery', icon: 'material-symbols:self-improvement' },
  { label: 'Share', to: '/share', icon: 'material-symbols:content-paste-go' }
] as const

function isMobileNavActive(path: string): boolean {
  if (path === '/') return route.path === '/'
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
      <!-- Sticky Top Header Container -->
      <div class="sticky top-0 z-30 w-full shrink-0">
        <StickyFocusHeader />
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
        class="flex-1 overflow-y-auto px-3.5 pt-4 pb-28 sm:px-6 md:pt-6 md:pb-12 bg-background focus:outline-none"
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

      <!-- Distraction Dump FAB on Mobile (hidden on /execute and Welcome screen) -->
      <button
        v-if="route.path !== '/execute' && !isWelcomeScreen"
        type="button"
        @click="focusStore.openDistractionDump()"
        class="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-4 z-30 md:hidden w-12 h-12 rounded-full bg-primary text-on-primary shadow-xl flex items-center justify-center active:scale-95 transition-all border-2 border-surface-bright"
        aria-label="Capture a distraction"
      >
        <Icon name="material-symbols:edit-note" class="text-[24px]" aria-hidden="true" />
      </button>

      <!-- Mobile Bottom Tab Bar (Thumb-zone navigation; hidden on Welcome screen) -->
      <nav
        v-if="!isWelcomeScreen"
        aria-label="Mobile Navigation"
        class="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 border-t border-surface-variant px-2 pt-1.5 pb-[calc(0.4rem+env(safe-area-inset-bottom,0px))] shadow-lg"
      >
        <div class="grid grid-cols-4 gap-1 max-w-md mx-auto">
          <NuxtLink
            v-for="item in mobileNavItems"
            :key="item.to"
            :to="item.to"
            :data-tour="item.to === '/execute' ? 'nav-execute' : (item.to === '/share' ? 'nav-share' : undefined)"
            class="relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors select-none"
            :class="isMobileNavActive(item.to)
              ? 'text-primary bg-primary/10'
              : 'text-on-surface-variant active:bg-surface-container-low'"
          >
            <div class="relative flex items-center justify-center">
              <Icon :name="item.icon" class="text-[21px]" aria-hidden="true" />
              <span
                v-if="item.to === '/execute' && focusStore.isRunning"
                class="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-primary animate-pulse"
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
