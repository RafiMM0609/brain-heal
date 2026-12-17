<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useFocusStore } from '~/stores/useFocusStore'
import { useMicroDelight } from '~/composables/useMicroDelight'
import { useStudyProgression } from '~/composables/useStudyProgression'

type BuddyMood = 'petting' | 'break' | 'combo' | 'focusing' | 'idle'
type EvolutionAccessory = 'none' | 'glasses' | 'headphones' | 'crown'
type WhisperCategory = 'focusing' | 'combo' | 'break' | 'petting'

const props = withDefaults(defineProps<{
  size?: 'sm' | 'md'
  showBubble?: boolean
}>(), {
  size: 'sm',
  showBubble: true
})

const focusStore = useFocusStore()
const { playPetPurrSound, spawnParticleBurst } = useMicroDelight()
const { level, rankTitle, comboCount, recordPet } = useStudyProgression()

const isPetting = ref(false)
const isBouncing = ref(false)
const whisperText = ref<string | null>(null)
const whisperTone = ref<WhisperCategory>('petting')

const whisperCursor: Record<WhisperCategory, number> = {
  focusing: 0,
  combo: 0,
  break: 0,
  petting: 0
}

let petTimer: ReturnType<typeof setTimeout> | null = null
let bounceTimer: ReturnType<typeof setTimeout> | null = null
let bubbleTimer: ReturnType<typeof setTimeout> | null = null

const isBreakMode = computed(() =>
  focusStore.mode === 'shortBreak' || focusStore.mode === 'longBreak'
)

const evolutionAccessory = computed<EvolutionAccessory>(() => {
  if (level.value >= 7) return 'crown'
  if (level.value >= 5) return 'headphones'
  if (level.value >= 3) return 'glasses'
  return 'none'
})

const buddyState = computed<BuddyMood>(() => {
  if (isPetting.value) return 'petting'
  if (isBreakMode.value) return 'break'
  if (comboCount.value >= 2) return 'combo'
  if (focusStore.isRunning) return 'focusing'
  return 'idle'
})

const buddyTitle = computed(() => {
  const rankTag = `Lv.${level.value} ${rankTitle.value}`
  if (buddyState.value === 'petting') return `Meow! (${rankTag})`
  if (buddyState.value === 'break') return `Lagi istirahat... (${rankTag})`
  if (buddyState.value === 'combo') return `Combo x${comboCount.value}! (${rankTag})`
  if (buddyState.value === 'focusing') return `Fokus bareng! (${rankTag})`
  return `Tap untuk menyapa (${rankTag})`
})

const buttonSizeClass = computed(() =>
  props.size === 'md' ? 'w-14 h-12 rounded-xl' : 'w-9 h-8 rounded-lg'
)

const svgSizeClass = computed(() =>
  props.size === 'md' ? 'w-12 h-10' : 'w-8 h-7'
)

const bubblePositionClass = computed(() =>
  props.size === 'md'
    ? 'bottom-full left-1/2 -translate-x-1/2 mb-1.5'
    : 'left-full ml-1.5 top-1/2 -translate-y-1/2'
)

const bubbleAccentClass = computed(() => {
  if (whisperTone.value === 'combo' || whisperTone.value === 'focusing') {
    return 'border-status-online/45 text-on-surface'
  }
  if (whisperTone.value === 'break') {
    return 'border-secondary/45 text-on-surface'
  }
  return 'border-primary/50 text-on-surface'
})

const bubbleDotClass = computed(() => {
  if (whisperTone.value === 'combo' || whisperTone.value === 'focusing') {
    return 'bg-status-online'
  }
  if (whisperTone.value === 'break') {
    return 'bg-secondary'
  }
  return 'bg-primary'
})

function pickWhisper(category: WhisperCategory): string {
  let pool: string[]
  if (category === 'focusing') {
    pool = ['Gas fokus! ✨', 'Otak makin tajam', 'Satu blok lagi!']
  } else if (category === 'combo') {
    pool = [`Combo x${comboCount.value}! On fire 🔥`, 'Flow state aktif!']
  } else if (category === 'break') {
    pool = ['Minum air dulu~', 'Rehat biar nempel', 'Napas pelan...']
  } else {
    pool = [
      'Meow! Semangat belajar',
      `Lv.${level.value} ${rankTitle.value}`,
      'Ayo beresin 1 task!'
    ]
  }

  const index = whisperCursor[category] % pool.length
  whisperCursor[category] += 1
  return pool[index]
}

function showWhisper(category: WhisperCategory) {
  if (!props.showBubble) return
  whisperTone.value = category
  whisperText.value = pickWhisper(category)
  if (bubbleTimer) clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => {
    whisperText.value = null
    bubbleTimer = null
  }, 2600)
}

watch(
  () => [focusStore.isRunning, isBreakMode.value] as const,
  ([running, onBreak], [prevRunning, prevOnBreak]) => {
    if (onBreak && !prevOnBreak) {
      showWhisper('break')
      return
    }
    if (running && !prevRunning) {
      if (onBreak) {
        showWhisper('break')
      } else if (comboCount.value >= 2) {
        showWhisper('combo')
      } else {
        showWhisper('focusing')
      }
    }
  }
)

watch(comboCount, (next, prev) => {
  if (next >= 2 && next > prev && !isBreakMode.value) {
    showWhisper('combo')
  }
})

function handlePet(event: MouseEvent) {
  isPetting.value = true
  if (petTimer) clearTimeout(petTimer)
  petTimer = setTimeout(() => {
    isPetting.value = false
    petTimer = null
  }, 1100)

  isBouncing.value = false
  if (bounceTimer) clearTimeout(bounceTimer)
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      isBouncing.value = true
    })
  } else {
    isBouncing.value = true
  }
  bounceTimer = setTimeout(() => {
    isBouncing.value = false
    bounceTimer = null
  }, 420)

  recordPet()
  playPetPurrSound()

  let x = event.clientX
  let y = event.clientY - 6
  if (event.clientX === 0 && event.clientY === 0 && event.currentTarget instanceof HTMLElement) {
    const rect = event.currentTarget.getBoundingClientRect()
    x = rect.left + rect.width / 2
    y = rect.top + rect.height / 2 - 6
  }
  spawnParticleBurst({ x, y })
  showWhisper('petting')
}

onBeforeUnmount(() => {
  if (petTimer) clearTimeout(petTimer)
  if (bounceTimer) clearTimeout(bounceTimer)
  if (bubbleTimer) clearTimeout(bubbleTimer)
})
</script>

<template>
  <div class="mini-cat-host relative inline-flex items-center justify-center shrink-0">
    <button
      type="button"
      @click="handlePet"
      :title="buddyTitle"
      :aria-label="buddyTitle"
      :data-mood="buddyState"
      :data-level="level"
      class="mini-cat relative inline-flex items-center justify-center hover:bg-surface-container-high/70 active:scale-90 transition-transform select-none shrink-0"
      :class="[
        buttonSizeClass,
        `state-${buddyState}`,
        { 'is-bouncing': isBouncing, 'is-running': focusStore.isRunning && !isBreakMode }
      ]"
    >
      <!-- Zero-filter crisp geometric evolving study cat (pure CSS GPU transforms only) -->
      <svg
        viewBox="0 0 40 34"
        class="cat-svg overflow-visible"
        :class="svgSizeClass"
        aria-hidden="true"
      >
        <!-- Subtle Combo Copper-Aurora Pulse Aura (no SVG filter) -->
        <g v-if="buddyState === 'combo'" class="cat-combo-aura" data-combo-aura="true">
          <ellipse
            cx="20"
            cy="19"
            rx="14.5"
            ry="13"
            fill="none"
            class="stroke-status-online/45"
            stroke-width="1.2"
          />
          <ellipse
            cx="20"
            cy="19"
            rx="16.5"
            ry="14.6"
            fill="none"
            class="stroke-primary/35"
            stroke-width="0.9"
            stroke-dasharray="3 3"
          />
        </g>

        <!-- Tail -->
        <path
          class="cat-tail"
          d="M 30 27 C 36 26, 37 19, 33 17"
          fill="none"
          stroke="currentColor"
          stroke-width="2.6"
          stroke-linecap="round"
        />

        <!-- Lv 5-6: Copper study headphones band (behind/over ears) -->
        <g v-if="evolutionAccessory === 'headphones'" data-accessory="headphones">
          <path
            d="M 8.8 15.5 C 8.8 4.2, 31.2 4.2, 31.2 15.5"
            fill="none"
            class="stroke-primary"
            stroke-width="2"
            stroke-linecap="round"
          />
          <rect
            x="6.8"
            y="14.5"
            width="3.2"
            height="6.2"
            rx="1.5"
            class="fill-primary stroke-surface-container-lowest"
            stroke-width="0.7"
          />
          <rect
            x="30"
            y="14.5"
            width="3.2"
            height="6.2"
            rx="1.5"
            class="fill-primary stroke-surface-container-lowest"
            stroke-width="0.7"
          />
          <circle cx="31.6" cy="17.6" r="0.7" class="fill-status-online" />
        </g>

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

        <!-- Lv 7+: Bioluminescent aurora crown & star spark above head -->
        <g v-if="evolutionAccessory === 'crown'" data-accessory="crown" class="cat-crown">
          <path
            d="M 15.5 9.6 L 16.5 5.4 L 18.7 7.6 L 20 4.3 L 21.3 7.6 L 23.5 5.4 L 24.5 9.6 Z"
            class="fill-status-online/90 stroke-on-surface/70"
            stroke-width="0.8"
            stroke-linejoin="round"
          />
          <path
            class="cat-crown-spark fill-status-online"
            d="M 20 0.3 L 20.55 1.75 L 22 2.3 L 20.55 2.85 L 20 4.3 L 19.45 2.85 L 18 2.3 L 19.45 1.75 Z"
          />
        </g>

        <!-- Eyes: Petting (^ ^ happy curved eyes) -->
        <g
          v-if="buddyState === 'petting'"
          data-eyes="petting"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          fill="none"
          class="text-status-online"
        >
          <path d="M 13.8 20 Q 16 17.2 18.2 20" />
          <path d="M 21.8 20 Q 24 17.2 26.2 20" />
        </g>

        <!-- Eyes: Sleeping (Break) -->
        <g
          v-else-if="buddyState === 'break'"
          data-eyes="break"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          fill="none"
          class="text-on-surface-variant"
        >
          <path d="M 14 19 Q 16 21 18 19" />
          <path d="M 22 19 Q 24 21 26 19" />
        </g>

        <!-- Eyes: Combo (Sparkling 4-point star eyes) -->
        <g v-else-if="buddyState === 'combo'" data-eyes="combo" class="cat-star-eyes">
          <path
            d="M 16 16.3 L 16.75 18.25 L 18.7 19 L 16.75 19.75 L 16 21.7 L 15.25 19.75 L 13.3 19 L 15.25 18.25 Z"
            class="fill-status-online"
          />
          <path
            d="M 24 16.3 L 24.75 18.25 L 26.7 19 L 24.75 19.75 L 24 21.7 L 23.25 19.75 L 21.3 19 L 23.25 18.25 Z"
            class="fill-status-online"
          />
          <circle cx="16" cy="19" r="0.65" class="fill-on-surface" />
          <circle cx="24" cy="19" r="0.65" class="fill-on-surface" />
        </g>

        <!-- Eyes: Awake / Focusing -->
        <g v-else :data-eyes="buddyState" class="cat-eyes">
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
          <circle cx="16.6" cy="18.3" r="0.55" class="fill-on-surface/85" />
          <circle cx="24.6" cy="18.3" r="0.55" class="fill-on-surface/85" />
        </g>

        <!-- Lv 3-4: Cute minimalist scholar glasses -->
        <g
          v-if="evolutionAccessory === 'glasses'"
          data-accessory="glasses"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
          class="text-primary"
        >
          <rect x="12.6" y="16.4" width="6.2" height="5.2" rx="1.5" />
          <rect x="21.2" y="16.4" width="6.2" height="5.2" rx="1.5" />
          <line x1="18.8" y1="18.8" x2="21.2" y2="18.8" />
          <line x1="10.2" y1="18.2" x2="12.6" y2="18.5" />
          <line x1="27.4" y1="18.5" x2="29.8" y2="18.2" />
        </g>

        <!-- Tiny nose -->
        <path d="M 19.2 21.8 L 20.8 21.8 L 20 22.8 Z" class="fill-primary/90" />

        <!-- Happy smile while being petted -->
        <path
          v-if="buddyState === 'petting'"
          d="M 18.6 23.5 Q 20 24.8 21.4 23.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.1"
          stroke-linecap="round"
          class="text-primary/90"
        />

        <!-- Tiny rising heart/spark SVG while petting -->
        <g v-if="buddyState === 'petting'" data-pet-heart="true" class="cat-pet-heart">
          <path
            d="M 32.5 9.2 C 32.5 8.1, 31.1 7.5, 30.3 8.4 C 29.5 7.5, 28.1 8.1, 28.1 9.2 C 28.1 10.6, 30.3 12, 30.3 12 C 30.3 12, 32.5 10.6, 32.5 9.2 Z"
            class="fill-status-online"
          />
          <path
            d="M 9 7 L 9.5 8.2 L 10.7 8.7 L 9.5 9.2 L 9 10.4 L 8.5 9.2 L 7.3 8.7 L 8.5 8.2 Z"
            class="fill-primary"
          />
        </g>
      </svg>

      <!-- Floating tiny 'z' when resting in Break mode -->
      <span
        v-if="buddyState === 'break'"
        data-sleep-zzz="true"
        class="cat-zzz absolute -top-1 right-0 text-[9px] font-mono font-bold text-primary pointer-events-none"
        aria-hidden="true"
      >
        z
      </span>
    </button>

    <!-- Non-blocking Micro-Speech Whisper Bubble -->
    <Transition name="cat-whisper">
      <div
        v-if="props.showBubble && whisperText"
        data-whisper-bubble="true"
        role="status"
        aria-live="polite"
        class="cat-bubble-wrap pointer-events-none select-none absolute z-30"
        :class="bubblePositionClass"
      >
        <span
          class="cat-bubble inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-highest/95 border shadow-md text-[11px] font-semibold leading-tight tracking-tight whitespace-nowrap"
          :class="bubbleAccentClass"
        >
          <span class="w-1.5 h-1.5 rounded-full shrink-0" :class="bubbleDotClass" aria-hidden="true" />
          <span>{{ whisperText }}</span>
        </span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.mini-cat {
  color: rgb(var(--color-primary));
}

.cat-tail {
  transform-origin: 30px 27px;
  animation: tailSway 3.6s ease-in-out infinite;
}

.state-focusing .cat-tail,
.state-combo .cat-tail {
  animation-duration: 1.7s;
}

.state-petting .cat-tail {
  animation-duration: 0.55s;
}

.state-break .cat-tail {
  animation: none;
}

.cat-eyes {
  transform-origin: 20px 19px;
  animation: catBlink 4.8s ease-in-out infinite;
}

.cat-star-eyes {
  transform-origin: 20px 19px;
  animation: starSparkle 1.8s ease-in-out infinite;
}

.state-focusing .cat-svg,
.state-combo.is-running .cat-svg {
  animation: focusBob 2.6s ease-in-out infinite;
}

.cat-combo-aura {
  transform-origin: 20px 19px;
  animation: comboAura 2.2s ease-in-out infinite;
}

.cat-crown {
  transform-origin: 20px 7px;
  animation: crownFloat 3s ease-in-out infinite;
}

.cat-crown-spark {
  transform-origin: 20px 2.3px;
  animation: starSparkle 1.9s ease-in-out infinite;
}

.cat-pet-heart {
  transform-origin: 30px 10px;
  animation: petHeartRise 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.is-bouncing {
  animation: happyBounce 380ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

.cat-zzz {
  animation: floatZ 2.4s ease-in-out infinite;
}

.cat-whisper-enter-active,
.cat-whisper-leave-active {
  transition: opacity 200ms ease;
}

.cat-whisper-enter-active .cat-bubble,
.cat-whisper-leave-active .cat-bubble {
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.cat-whisper-enter-from,
.cat-whisper-leave-to {
  opacity: 0;
}

.cat-whisper-enter-from .cat-bubble,
.cat-whisper-leave-to .cat-bubble {
  transform: translateY(4px) scale(0.94);
}

@keyframes tailSway {
  0%, 100% { transform: rotate(-6deg); }
  50% { transform: rotate(10deg); }
}

@keyframes catBlink {
  0%, 92%, 100% { transform: scaleY(1); }
  96% { transform: scaleY(0.12); }
}

@keyframes starSparkle {
  0%, 100% { transform: scale(0.92); opacity: 0.85; }
  50% { transform: scale(1.1); opacity: 1; }
}

@keyframes focusBob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-1.5px); }
}

@keyframes comboAura {
  0%, 100% { transform: scale(0.96); opacity: 0.45; }
  50% { transform: scale(1.06); opacity: 0.9; }
}

@keyframes crownFloat {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-1.2px); }
}

@keyframes petHeartRise {
  0% { opacity: 0; transform: translateY(4px) scale(0.7); }
  25% { opacity: 1; transform: translateY(0) scale(1.05); }
  100% { opacity: 0; transform: translateY(-7px) scale(0.95); }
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

@media (prefers-reduced-motion: reduce) {
  .cat-tail,
  .cat-eyes,
  .cat-star-eyes,
  .cat-svg,
  .cat-combo-aura,
  .cat-crown,
  .cat-crown-spark,
  .cat-pet-heart,
  .is-bouncing,
  .cat-zzz {
    animation: none !important;
  }

  .cat-whisper-enter-active,
  .cat-whisper-leave-active,
  .cat-whisper-enter-active .cat-bubble,
  .cat-whisper-leave-active .cat-bubble {
    transition: none !important;
  }
}
</style>
