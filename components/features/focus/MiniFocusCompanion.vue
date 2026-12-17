<script setup lang="ts">
import { ref, computed } from 'vue'
import { useFocusStore } from '~/stores/useFocusStore'
import { useMicroDelight } from '~/composables/useMicroDelight'

const focusStore = useFocusStore()
const { playAddSound, spawnParticleBurst } = useMicroDelight()

const isBouncing = ref(false)
let bounceTimer: ReturnType<typeof setTimeout> | null = null

const buddyState = computed<'focusing' | 'break' | 'idle'>(() => {
  if (focusStore.mode === 'shortBreak' || focusStore.mode === 'longBreak') {
    return 'break'
  }
  if (focusStore.isRunning) {
    return 'focusing'
  }
  return 'idle'
})

const buddyTitle = computed(() => {
  if (buddyState.value === 'focusing') return 'Fokus bareng!'
  if (buddyState.value === 'break') return 'Lagi istirahat...'
  return 'Tap untuk menyapa'
})

function handlePet(event: MouseEvent) {
  isBouncing.value = false
  if (bounceTimer) clearTimeout(bounceTimer)
  requestAnimationFrame(() => {
    isBouncing.value = true
  })
  bounceTimer = setTimeout(() => {
    isBouncing.value = false
  }, 420)

  playAddSound()
  spawnParticleBurst({ x: event.clientX, y: event.clientY - 6 })
}
</script>

<template>
  <button
    type="button"
    @click="handlePet"
    :title="buddyTitle"
    :aria-label="buddyTitle"
    class="mini-cat relative inline-flex items-center justify-center w-9 h-8 rounded-lg hover:bg-surface-container-high/70 active:scale-90 transition-transform select-none shrink-0"
    :class="[`state-${buddyState}`, { 'is-bouncing': isBouncing }]"
  >
    <!-- Zero-filter crisp geometric mini cat (pure CSS GPU transforms only) -->
    <svg viewBox="0 0 40 34" class="w-8 h-7 overflow-visible" aria-hidden="true">
      <!-- Tail -->
      <path
        class="cat-tail"
        d="M 30 27 C 36 26, 37 19, 33 17"
        fill="none"
        stroke="currentColor"
        stroke-width="2.6"
        stroke-linecap="round"
      />
      <!-- Body & Head silhouette -->
      <path
        d="M 10 14 L 12 6 L 17 11 L 23 11 L 28 6 L 30 14 C 32 18, 31 28, 26 29 L 14 29 C 9 28, 8 18, 10 14 Z"
        class="fill-surface-container-highest stroke-primary/80"
        stroke-width="1.6"
        stroke-linejoin="round"
      />
      <!-- Inner ears -->
      <path d="M 12.6 8.5 L 15 11.2 L 11.8 11.8 Z" class="fill-primary/60" />
      <path d="M 27.4 8.5 L 25 11.2 L 28.2 11.8 Z" class="fill-primary/60" />

      <!-- Eyes: Sleeping (Break) -->
      <g v-if="buddyState === 'break'" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none" class="text-on-surface-variant">
        <path d="M 14 19 Q 16 21 18 19" />
        <path d="M 22 19 Q 24 21 26 19" />
      </g>

      <!-- Eyes: Awake / Focusing -->
      <g v-else class="cat-eyes">
        <circle
          cx="16"
          cy="19"
          r="1.9"
          :class="buddyState === 'focusing' ? 'fill-status-online' : 'fill-primary'"
        />
        <circle
          cx="24"
          cy="19"
          r="1.9"
          :class="buddyState === 'focusing' ? 'fill-status-online' : 'fill-primary'"
        />
      </g>

      <!-- Tiny nose -->
      <path d="M 19.2 21.8 L 20.8 21.8 L 20 22.8 Z" class="fill-primary/90" />
    </svg>

    <!-- Floating tiny 'z' when resting in Break mode -->
    <span
      v-if="buddyState === 'break'"
      class="cat-zzz absolute -top-1 right-0 text-[9px] font-mono font-bold text-primary pointer-events-none"
      aria-hidden="true"
    >
      z
    </span>
  </button>
</template>

<style scoped>
.mini-cat {
  color: rgb(var(--color-primary));
}

.cat-tail {
  transform-origin: 30px 27px;
  animation: tailSway 3.6s ease-in-out infinite;
}

.state-focusing .cat-tail {
  animation-duration: 1.8s;
}

.state-break .cat-tail {
  animation: none;
}

.cat-eyes {
  transform-origin: 20px 19px;
  animation: catBlink 4.8s ease-in-out infinite;
}

.state-focusing svg {
  animation: focusBob 2.6s ease-in-out infinite;
}

.is-bouncing {
  animation: happyBounce 380ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

.cat-zzz {
  animation: floatZ 2.4s ease-in-out infinite;
}

@keyframes tailSway {
  0%, 100% { transform: rotate(-6deg); }
  50% { transform: rotate(10deg); }
}

@keyframes catBlink {
  0%, 92%, 100% { transform: scaleY(1); }
  96% { transform: scaleY(0.12); }
}

@keyframes focusBob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-1.5px); }
}

@keyframes happyBounce {
  0% { transform: scale(1); }
  45% { transform: scale(1.18) translateY(-2px); }
  100% { transform: scale(1); }
}

@keyframes floatZ {
  0% { opacity: 0; transform: translate(0, 2px) scale(0.8); }
  50% { opacity: 0.9; transform: translate(2px, -3px) scale(1); }
  100% { opacity: 0; transform: translate(4px, -7px) scale(1.1); }
}
</style>
