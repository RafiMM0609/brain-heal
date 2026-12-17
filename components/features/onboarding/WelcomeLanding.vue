<script setup lang="ts">
import { useAuthStore } from '~/stores/useAuthStore'
import { useToast } from '~/composables/useToast'

const authStore = useAuthStore()
const { showToast } = useToast()
const isGuestLoading = ref(false)

// Lightweight self-contained interactive preview state (does not mutate real stores)
const previewRunning = ref(false)
const previewSeconds = ref(25 * 60)
const previewXp = ref(285)
const previewPetted = ref(false)
const previewWhisper = ref('')
let previewTimer: ReturnType<typeof setInterval> | null = null
let petResetTimer: ReturnType<typeof setTimeout> | null = null
let whisperResetTimer: ReturnType<typeof setTimeout> | null = null

const previewFormattedTime = computed(() => {
  const m = Math.floor(previewSeconds.value / 60)
  const s = previewSeconds.value % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
})

function showPreviewWhisper(text: string) {
  previewWhisper.value = text
  if (whisperResetTimer) clearTimeout(whisperResetTimer)
  whisperResetTimer = setTimeout(() => {
    previewWhisper.value = ''
  }, 2200)
}

function togglePreviewTimer() {
  previewRunning.value = !previewRunning.value
  if (previewRunning.value) {
    if (previewSeconds.value <= 0) previewSeconds.value = 25 * 60
    showPreviewWhisper('Gas fokus! ✨')
    if (previewTimer) clearInterval(previewTimer)
    previewTimer = setInterval(() => {
      if (previewSeconds.value > 0) {
        previewSeconds.value -= 1
      } else {
        previewRunning.value = false
        if (previewTimer) {
          clearInterval(previewTimer)
          previewTimer = null
        }
      }
    }, 1000)
  } else {
    if (previewTimer) {
      clearInterval(previewTimer)
      previewTimer = null
    }
    showPreviewWhisper('Jeda sebentar~')
  }
}

function handlePetPreviewCat() {
  previewPetted.value = true
  previewXp.value += 5
  showPreviewWhisper(previewRunning.value ? 'Flow state aktif!' : 'Meow! Siap belajar?')
  if (petResetTimer) clearTimeout(petResetTimer)
  petResetTimer = setTimeout(() => {
    previewPetted.value = false
  }, 900)
}

onUnmounted(() => {
  if (previewTimer) clearInterval(previewTimer)
  if (petResetTimer) clearTimeout(petResetTimer)
  if (whisperResetTimer) clearTimeout(whisperResetTimer)
})

const highlights = [
  {
    icon: 'material-symbols:grid-view',
    title: '1. Prep',
    desc: 'Tangkap tugas & materi belajar cepat, lalu sortir mana yang Do First atau Schedule.'
  },
  {
    icon: 'material-symbols:bolt',
    title: '2. Execute',
    desc: 'Fokus satu blok dengan timer pomodoro, ambient sound, cat companion, dan XP combo.'
  },
  {
    icon: 'material-symbols:content-paste-go',
    title: '3. Share',
    desc: 'Kirim catatan, link, dan screenshot belajar antar HP & laptop dalam 1 klik.'
  }
] as const

async function handleStartGuest() {
  if (isGuestLoading.value) return
  isGuestLoading.value = true
  try {
    await authStore.loginAsGuest()
  } catch {
    showToast('Gagal membuat sesi guest. Coba lagi ya.', 'error')
  } finally {
    isGuestLoading.value = false
  }
}
</script>

<template>
  <section class="py-6 sm:py-10 px-1 flex flex-col items-center text-center max-w-3xl mx-auto">
    <!-- Brand Mark -->
    <div class="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-surface-container-low border border-surface-variant/80 zeroman-edge mb-5">
      <img
        src="/favicon.svg"
        alt="NeuralFlow"
        width="24"
        height="24"
        class="w-6 h-6 rounded-lg shadow-xs"
      />
      <span class="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
        NeuralFlow · Study Arena
      </span>
    </div>

    <h1 class="text-2xl sm:text-4xl font-extrabold text-on-surface tracking-tight leading-tight max-w-xl">
      Belajar lebih dalam, <span class="text-primary">tanpa berantakan.</span>
    </h1>

    <p class="mt-3 text-sm sm:text-base text-on-surface-variant max-w-lg leading-relaxed">
      Ruang fokus ringan dengan timer pomodoro, cat companion, XP streak, dan cross-device share.
    </p>

    <!-- Primary CTAs -->
    <div class="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto">
      <button
        type="button"
        @click="handleStartGuest"
        :disabled="isGuestLoading"
        class="w-full sm:w-auto min-h-12 px-6 py-3 rounded-xl bg-primary text-on-primary font-bold text-sm sm:text-base shadow-md hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
      >
        <Icon
          :name="isGuestLoading ? 'material-symbols:progress-activity' : 'material-symbols:bolt'"
          class="text-[20px]"
          :class="{ 'animate-spin': isGuestLoading }"
          aria-hidden="true"
        />
        <span>{{ isGuestLoading ? 'Menyiapkan ruang belajar...' : 'Mulai Belajar (Guest)' }}</span>
      </button>

      <NuxtLink
        to="/login"
        class="w-full sm:w-auto min-h-12 px-6 py-3 rounded-xl border border-surface-variant bg-surface-container-low zeroman-edge text-on-surface font-semibold text-sm sm:text-base hover:border-primary/40 hover:bg-surface-container active:scale-[0.98] transition-all flex items-center justify-center gap-2"
      >
        <Icon name="material-symbols:login" class="text-[20px] text-primary" aria-hidden="true" />
        <span>Sign In / Daftar</span>
      </NuxtLink>
    </div>

    <!-- Miniature Interactive Study Preview Card -->
    <div
      class="mt-8 w-full max-w-lg rounded-2xl bg-surface-container-low border border-surface-variant p-4 text-left zeroman-edge transition-all"
      :class="previewRunning ? 'focus-card-living' : 'hover:border-primary/35'"
      aria-label="Pratinjau interaktif ruang fokus"
    >
      <!-- Top Bar: Live Status + Study XP Badge -->
      <div class="flex items-center justify-between gap-2 pb-3 border-b border-surface-variant/60">
        <div class="flex items-center gap-2 min-w-0">
          <span
            class="w-2 h-2 rounded-full shrink-0 transition-colors"
            :class="previewRunning ? 'bg-status-online animate-pulse' : 'bg-primary'"
            aria-hidden="true"
          />
          <span class="text-xs font-bold text-on-surface truncate">
            Review Materi · Active Recall
          </span>
        </div>

        <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/12 border border-primary/25 shrink-0">
          <Icon name="material-symbols:bolt" class="text-[13px] text-primary" aria-hidden="true" />
          <span class="text-[11px] font-bold text-primary font-mono">Lv.3</span>
          <span class="text-[10px] text-on-surface-variant font-mono">{{ previewXp }} XP</span>
        </div>
      </div>

      <!-- Center Row: Interactive Mini Cat + Monospace Timer + Play Button -->
      <div class="py-3.5 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <!-- Pure SVG Interactive Mini Cat Preview -->
          <div class="relative shrink-0">
            <span
              v-if="previewWhisper"
              class="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-surface-container-highest border border-primary/35 text-[10px] font-semibold text-on-surface shadow-sm pointer-events-none"
            >
              {{ previewWhisper }}
            </span>
            <button
              type="button"
              @click="handlePetPreviewCat"
              class="w-12 h-11 rounded-xl bg-surface-container border border-surface-variant/70 hover:border-primary/45 active:scale-90 transition-all flex items-center justify-center"
              :class="{ 'scale-105 border-primary/60': previewPetted }"
              title="Tap kucing untuk menyapa"
              aria-label="Tap kucing pratinjau"
            >
              <svg viewBox="0 0 40 34" class="w-10 h-8 overflow-visible" aria-hidden="true">
                <path
                  d="M 30 27 C 36 26, 37 19, 33 17"
                  fill="none"
                  stroke="rgb(var(--color-primary))"
                  stroke-width="2.4"
                  stroke-linecap="round"
                />
                <path
                  d="M 10 14 L 12 6 L 17 11 L 23 11 L 28 6 L 30 14 C 32 18, 31 28, 26 29 L 14 29 C 9 28, 8 18, 10 14 Z"
                  class="fill-surface-container-highest stroke-primary/80"
                  stroke-width="1.6"
                  stroke-linejoin="round"
                />
                <path d="M 12.6 8.5 L 15 11.2 L 11.8 11.8 Z" class="fill-primary/60" />
                <path d="M 27.4 8.5 L 25 11.2 L 28.2 11.8 Z" class="fill-primary/60" />
                <!-- Happy eyes when petted -->
                <g v-if="previewPetted" stroke="rgb(var(--color-status-online))" stroke-width="1.8" stroke-linecap="round" fill="none">
                  <path d="M 13.8 19.5 Q 16 17 18.2 19.5" />
                  <path d="M 21.8 19.5 Q 24 17 26.2 19.5" />
                </g>
                <!-- Awake / Focusing eyes -->
                <g v-else>
                  <circle
                    cx="16"
                    cy="19"
                    r="1.9"
                    :class="previewRunning ? 'fill-status-online' : 'fill-primary'"
                  />
                  <circle
                    cx="24"
                    cy="19"
                    r="1.9"
                    :class="previewRunning ? 'fill-status-online' : 'fill-primary'"
                  />
                </g>
                <!-- Minimal scholar glasses -->
                <rect x="12.5" y="16.2" width="6.8" height="5.4" rx="1.6" fill="none" stroke="rgb(var(--color-primary))" stroke-width="1.1" opacity="0.85" />
                <rect x="20.7" y="16.2" width="6.8" height="5.4" rx="1.6" fill="none" stroke="rgb(var(--color-primary))" stroke-width="1.1" opacity="0.85" />
                <line x1="19.3" y1="18.8" x2="20.7" y2="18.8" stroke="rgb(var(--color-primary))" stroke-width="1.1" opacity="0.85" />
                <path d="M 19.2 22.2 L 20.8 22.2 L 20 23.1 Z" class="fill-primary/90" />
              </svg>
            </button>
          </div>

          <!-- Timer Readout -->
          <div class="min-w-0">
            <div class="font-mono text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface leading-none">
              {{ previewFormattedTime }}
            </div>
            <div class="mt-1 flex items-center gap-2 text-[11px] text-on-surface-variant">
              <span class="font-semibold" :class="previewRunning ? 'text-status-online' : 'text-primary'">
                {{ previewRunning ? 'Focusing · Deep Study' : 'Pomodoro 25m' }}
              </span>
              <span class="opacity-45">•</span>
              <span class="font-mono">x1.5 Combo</span>
            </div>
          </div>
        </div>

        <!-- Preview Play / Pause Button -->
        <button
          type="button"
          @click="togglePreviewTimer"
          class="w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90 shadow-sm"
          :class="previewRunning
            ? 'bg-status-online/15 text-status-online border border-status-online/45 hover:bg-status-online/25'
            : 'bg-primary text-on-primary hover:opacity-95'"
          :title="previewRunning ? 'Jeda pratinjau timer' : 'Coba jalankan pratinjau timer'"
          :aria-label="previewRunning ? 'Jeda pratinjau timer' : 'Coba jalankan pratinjau timer'"
        >
          <Icon :name="previewRunning ? 'material-symbols:pause' : 'material-symbols:play-arrow'" class="text-[22px]" aria-hidden="true" />
        </button>
      </div>

      <!-- Footer Micro-strip -->
      <div class="pt-2.5 border-t border-surface-variant/60 flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
        <div class="flex items-center gap-1.5">
          <span>Energy</span>
          <span class="inline-flex items-center gap-1" aria-hidden="true">
            <span class="w-2 h-2 rounded-full bg-primary" />
            <span class="w-2 h-2 rounded-full bg-primary" />
            <span class="w-2 h-2 rounded-full bg-surface-variant" />
            <span class="w-2 h-2 rounded-full bg-surface-variant" />
          </span>
        </div>
        <span class="text-outline">Tap kucing atau Play untuk coba</span>
      </div>
    </div>

    <!-- 3-Step Workflow Cards -->
    <div class="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-3.5 w-full text-left">
      <div
        v-for="item in highlights"
        :key="item.title"
        class="p-4 rounded-2xl bg-surface-container-low border border-surface-variant zeroman-edge flex flex-col gap-2"
      >
        <div class="w-9 h-9 rounded-xl bg-primary/12 text-primary flex items-center justify-center">
          <Icon :name="item.icon" class="text-[20px]" aria-hidden="true" />
        </div>
        <h2 class="text-sm font-bold text-on-surface">{{ item.title }}</h2>
        <p class="text-xs text-on-surface-variant leading-relaxed">{{ item.desc }}</p>
      </div>
    </div>
  </section>
</template>
