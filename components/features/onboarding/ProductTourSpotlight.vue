<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useProductTour, findVisibleTourTarget } from '~/composables/useProductTour'

const {
  isTourActive,
  currentStepIndex,
  currentStep,
  totalSteps,
  nextStep,
  prevStep,
  skipTour
} = useProductTour()

interface SpotlightRect {
  top: number
  left: number
  width: number
  height: number
}

const spotlight = ref<SpotlightRect | null>(null)
const viewportWidth = ref(390)
const viewportHeight = ref(844)
const SPOTLIGHT_PAD = 6

function measureTarget() {
  if (typeof window === 'undefined' || !currentStep.value) return
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight

  const el = findVisibleTourTarget(currentStep.value.selector)
  if (!el) {
    spotlight.value = null
    return
  }

  const rect = el.getBoundingClientRect()
  if (rect.top < 0 || rect.bottom > window.innerHeight) {
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    } catch {
      // Ignore unsupported scrollIntoView options.
    }
  }

  const updated = el.getBoundingClientRect()
  spotlight.value = {
    top: Math.max(4, updated.top - SPOTLIGHT_PAD),
    left: Math.max(4, updated.left - SPOTLIGHT_PAD),
    width: Math.min(window.innerWidth - 8, updated.width + SPOTLIGHT_PAD * 2),
    height: updated.height + SPOTLIGHT_PAD * 2
  }
}

const spotlightStyle = computed(() => {
  if (!spotlight.value) return {}
  return {
    top: `${Math.round(spotlight.value.top)}px`,
    left: `${Math.round(spotlight.value.left)}px`,
    width: `${Math.round(spotlight.value.width)}px`,
    height: `${Math.round(spotlight.value.height)}px`
  }
})

const tooltipStyle = computed(() => {
  const cardWidth = Math.min(320, viewportWidth.value - 24)
  if (!spotlight.value) {
    return {
      top: '50%',
      left: `${Math.round((viewportWidth.value - cardWidth) / 2)}px`,
      width: `${Math.round(cardWidth)}px`,
      transform: 'translateY(-50%)'
    }
  }

  const s = spotlight.value
  const estimatedHeight = 195
  const spaceBelow = viewportHeight.value - (s.top + s.height)
  const placeAbove = spaceBelow < estimatedHeight + 20 && s.top > estimatedHeight + 16

  const top = placeAbove
    ? Math.max(12, s.top - estimatedHeight - 12)
    : Math.min(viewportHeight.value - estimatedHeight - 12, s.top + s.height + 12)

  const centeredLeft = s.left + s.width / 2 - cardWidth / 2
  const left = Math.max(12, Math.min(viewportWidth.value - cardWidth - 12, centeredLeft))

  return {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    width: `${Math.round(cardWidth)}px`
  }
})

function handleKeydown(e: KeyboardEvent) {
  if (!isTourActive.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    skipTour()
  } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
    e.preventDefault()
    nextStep()
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    prevStep()
  }
}

watch(
  [isTourActive, currentStepIndex],
  async ([active]) => {
    if (!active) return
    await nextTick()
    measureTarget()
    setTimeout(measureTarget, 220)
  },
  { immediate: true }
)

onMounted(() => {
  window.addEventListener('resize', measureTarget, { passive: true })
  window.addEventListener('scroll', measureTarget, { passive: true, capture: true })
  window.addEventListener('keydown', handleKeydown)
  measureTarget()
})

onUnmounted(() => {
  window.removeEventListener('resize', measureTarget)
  window.removeEventListener('scroll', measureTarget, { capture: true })
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isTourActive && currentStep"
      class="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      :aria-label="`Panduan Cepat: ${currentStep.title}`"
    >
      <!-- Click-catcher layer -->
      <div class="fixed inset-0" @click="skipTour" />

      <!-- Fallback dim backdrop if target rect not found -->
      <div
        v-if="!spotlight"
        class="fixed inset-0 bg-black/65 pointer-events-none"
      />

      <!-- Animated Spotlight Cutout -->
      <div
        v-else
        :style="spotlightStyle"
        class="tour-spotlight fixed rounded-2xl pointer-events-none border-2 border-primary"
      />

      <!-- Floating Enterprise Tooltip Card -->
      <div
        :style="tooltipStyle"
        class="tour-card fixed bg-surface-bright text-on-surface border border-surface-variant rounded-2xl shadow-2xl p-4 z-10"
        @click.stop
      >
        <div class="flex items-center justify-between gap-2 mb-2">
          <div class="inline-flex items-center gap-1.5 text-primary">
            <Icon :name="currentStep.icon" class="text-[18px]" aria-hidden="true" />
            <span class="text-sm font-bold text-on-surface">{{ currentStep.title }}</span>
          </div>
          <span class="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary shrink-0">
            {{ currentStepIndex + 1 }} / {{ totalSteps }}
          </span>
        </div>

        <p class="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
          {{ currentStep.description }}
        </p>

        <!-- Step Dots & Controls -->
        <div class="mt-4 pt-3 border-t border-surface-variant flex items-center justify-between gap-2">
          <button
            type="button"
            @click="skipTour"
            class="text-xs font-semibold text-on-surface-variant hover:text-on-surface px-1.5 py-1 rounded-lg transition-colors"
          >
            Lewati
          </button>

          <div class="flex items-center gap-1.5" aria-hidden="true">
            <span
              v-for="idx in totalSteps"
              :key="idx"
              class="h-1.5 rounded-full transition-all duration-200"
              :class="idx - 1 === currentStepIndex ? 'w-4 bg-primary' : 'w-1.5 bg-surface-variant'"
            />
          </div>

          <div class="flex items-center gap-1.5">
            <button
              v-if="currentStepIndex > 0"
              type="button"
              @click="prevStep"
              class="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-on-surface-variant hover:bg-surface-container-low transition-colors"
            >
              Kembali
            </button>
            <button
              type="button"
              @click="nextStep"
              class="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-bold hover:bg-primary-container active:scale-95 transition-all shadow-2xs"
            >
              {{ currentStepIndex === totalSteps - 1 ? 'Selesai' : 'Lanjut' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.tour-spotlight {
  box-shadow:
    0 0 0 9999px rgba(7, 17, 30, 0.68),
    0 0 0 4px rgb(var(--color-primary) / 0.28);
  transition:
    top 240ms cubic-bezier(0.22, 1, 0.36, 1),
    left 240ms cubic-bezier(0.22, 1, 0.36, 1),
    width 240ms cubic-bezier(0.22, 1, 0.36, 1),
    height 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.tour-card {
  transition:
    top 240ms cubic-bezier(0.22, 1, 0.36, 1),
    left 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
</style>
