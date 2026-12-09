<script setup lang="ts">
import { useAuthStore } from '~/stores/useAuthStore'
import { useToast } from '~/composables/useToast'

const authStore = useAuthStore()
const { showToast } = useToast()
const isGuestLoading = ref(false)

const highlights = [
  {
    icon: 'material-symbols:grid-view',
    title: '1. Prep',
    desc: 'Tangkap task cepat lalu sortir mana yang Do First, Schedule, atau cukup swipe dari Inbox.'
  },
  {
    icon: 'material-symbols:bolt',
    title: '2. Execute',
    desc: 'Fokus satu task dengan timer akurat, ambient sound, dan kontrol langsung dari Lock Screen.'
  },
  {
    icon: 'material-symbols:content-paste-go',
    title: '3. Share',
    desc: 'Kirim teks, link, dan screenshot antar HP & laptop dalam 1 klik tanpa repot.'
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
  <section class="py-6 sm:py-12 px-1 flex flex-col items-center text-center max-w-3xl mx-auto">
    <!-- Brand Mark -->
    <img
      src="/favicon.svg"
      alt="NeuralFlow"
      width="64"
      height="64"
      class="w-16 h-16 rounded-2xl shadow-md mb-5"
    />

    <h1 class="text-2xl sm:text-4xl font-extrabold text-primary tracking-tight leading-tight max-w-xl">
      Focus without the mental clutter.
    </h1>

    <p class="mt-3 text-sm sm:text-base text-on-surface-variant max-w-lg leading-relaxed">
      Ruang kerja ringan untuk memilah prioritas, menjaga fokus tanpa distraksi, dan memindahkan catatan antar HP &amp; laptop.
    </p>

    <!-- Primary CTAs -->
    <div class="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto">
      <button
        type="button"
        @click="handleStartGuest"
        :disabled="isGuestLoading"
        class="w-full sm:w-auto min-h-12 px-6 py-3 rounded-xl bg-primary text-on-primary font-bold text-sm sm:text-base shadow-sm hover:bg-primary-container active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
      >
        <Icon
          :name="isGuestLoading ? 'material-symbols:progress-activity' : 'material-symbols:bolt'"
          class="text-[20px]"
          :class="{ 'animate-spin': isGuestLoading }"
          aria-hidden="true"
        />
        <span>{{ isGuestLoading ? 'Menyiapkan ruang kerja...' : 'Coba Langsung (Guest)' }}</span>
      </button>

      <NuxtLink
        to="/login"
        class="w-full sm:w-auto min-h-12 px-6 py-3 rounded-xl border border-surface-variant bg-surface-bright text-on-surface font-semibold text-sm sm:text-base hover:bg-surface-container-low active:scale-[0.98] transition-all flex items-center justify-center gap-2"
      >
        <Icon name="material-symbols:login" class="text-[20px] text-primary" aria-hidden="true" />
        <span>Sign In / Daftar</span>
      </NuxtLink>
    </div>

    <!-- 3-Step Workflow Cards -->
    <div class="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-3.5 w-full text-left">
      <div
        v-for="item in highlights"
        :key="item.title"
        class="p-4 rounded-2xl bg-surface-container-low border border-surface-variant flex flex-col gap-2"
      >
        <div class="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
          <Icon :name="item.icon" class="text-[20px]" aria-hidden="true" />
        </div>
        <h2 class="text-sm font-bold text-on-surface">{{ item.title }}</h2>
        <p class="text-xs text-on-surface-variant leading-relaxed">{{ item.desc }}</p>
      </div>
    </div>
  </section>
</template>
