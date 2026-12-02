<script setup lang="ts">
import { useAuthStore } from '~/stores/useAuthStore'
import { useDocumentPiP } from '~/composables/useDocumentPiP'
import { useUpstashStatus } from '~/composables/useUpstashStatus'
import { useCatCompanion } from '~/composables/useCatCompanion'

const authStore = useAuthStore()
const router = useRouter()
const route = useRoute()
const { pipWindow, isSupported, togglePiP } = useDocumentPiP()
const {
  requestNotificationPermission,
  setupWebPush,
  sendTestPush,
  isPermissionGranted
} = useAudioNotification()
const { isConnected: isRedisConnected, latency: redisLatency } = useUpstashStatus()
const { settings: companionSettings } = useCatCompanion()
const { isDark, toggle: toggleColorMode } = useColorMode()

const isProfileMenuOpen = ref(false)
const isTestingPush = ref(false)
const profileMenuRef = ref<HTMLElement | null>(null)

interface NavItem {
  label: string
  to: string
  icon: string
}

const navItems: NavItem[] = [
  { label: 'Prep', to: '/', icon: 'material-symbols:grid-view' },
  { label: 'Execute', to: '/execute', icon: 'material-symbols:bolt' },
  { label: 'Recovery', to: '/recovery', icon: 'material-symbols:self-improvement' },
  { label: 'Share', to: '/share', icon: 'material-symbols:content-paste-go' }
]

function isLinkActive(path: string): boolean {
  if (path === '/') return route.path === '/'
  return route.path.startsWith(path)
}

function toggleProfileMenu() {
  isProfileMenuOpen.value = !isProfileMenuOpen.value
}

function closeProfileMenu() {
  isProfileMenuOpen.value = false
}

function handleLogout() {
  closeProfileMenu()
  authStore.logout()
  router.push('/login')
}

function handleClickOutside(event: MouseEvent) {
  if (profileMenuRef.value && !profileMenuRef.value.contains(event.target as Node)) {
    isProfileMenuOpen.value = false
  }
}

async function handleTestPush() {
  if (isTestingPush.value) return
  isTestingPush.value = true
  try {
    await sendTestPush()
  } finally {
    isTestingPush.value = false
  }
}

onMounted(() => {
  window.addEventListener('click', handleClickOutside)
  if (isPermissionGranted.value) {
    setupWebPush().catch(() => {})
  }
})

onUnmounted(() => {
  window.removeEventListener('click', handleClickOutside)
})
</script>

<template>
  <header
    class="bg-surface/95 backdrop-blur-md shadow-xs w-full px-3 sm:px-5 py-2 border-b border-surface-variant transition-all"
    :class="route.path === '/execute' ? 'pt-safe' : 'md:pt-safe'"
  >
    <div class="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 md:gap-4">
      <!-- Brand + Compact Sync Indicator -->
      <NuxtLink to="/" class="order-1 flex items-center gap-2 min-w-0 shrink-0 group">
        <div class="w-7 h-7 rounded-lg bg-primary text-on-primary flex items-center justify-center font-extrabold text-[11px] tracking-tight shrink-0 shadow-xs group-hover:bg-primary-container transition-colors">
          NF
        </div>
        <span class="text-sm font-bold text-primary tracking-tight truncate">NeuralFlow</span>
        <span
          class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all"
          :class="isRedisConnected ? 'bg-status-online-surface border-status-online/40 text-status-online' : 'bg-status-warn-surface border-status-warn/40 text-status-warn'"
          :title="isRedisConnected ? `Upstash Redis Connected (${redisLatency !== null ? redisLatency + 'ms latency' : 'active'})` : 'Upstash disconnected (local memory fallback)'"
        >
          <span
            class="w-1.5 h-1.5 rounded-full transition-colors"
            :class="isRedisConnected ? 'bg-status-online' : 'bg-status-warn'"
          />
          <span class="hidden lg:inline">
            {{ isRedisConnected ? 'Synced' : 'Offline' }}
          </span>
        </span>
      </NuxtLink>

      <!-- Top Navigation Pill (Desktop inline center, Mobile full-width row 2) -->
      <nav
        aria-label="Primary Navigation"
        class="order-3 w-full md:order-2 md:w-auto grid grid-cols-4 md:inline-flex items-center gap-1 p-1 rounded-xl bg-surface-container-low border border-surface-variant"
      >
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap min-h-9"
          :class="isLinkActive(item.to)
            ? 'bg-primary text-on-primary font-semibold shadow-xs'
            : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high/70'"
        >
          <Icon :name="item.icon" class="text-[16px] shrink-0" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </nav>

      <!-- Right Compact Utility Icons -->
      <div class="order-2 md:order-3 flex items-center gap-1 shrink-0">
        <!-- Document Picture-in-Picture Focus Anchor Trigger -->
        <button
          v-if="isSupported"
          @click="togglePiP()"
          class="hidden sm:flex p-1.5 min-h-9 min-w-9 text-on-surface-variant hover:bg-surface-container-low hover:text-primary rounded-lg transition-colors items-center justify-center"
          :class="{ 'bg-secondary/20 text-secondary': pipWindow }"
          :aria-pressed="!!pipWindow"
          aria-label="Open floating focus window (Picture-in-Picture)"
        >
          <Icon name="material-symbols:picture-in-picture-alt" class="text-[18px]" aria-hidden="true" />
        </button>

        <!-- Focus Cat Companion Quick Trigger -->
        <button
          @click="companionSettings.enabled = !companionSettings.enabled"
          class="p-1.5 min-h-9 min-w-9 text-on-surface-variant hover:bg-surface-container-low hover:text-primary rounded-lg transition-colors flex items-center justify-center relative"
          :class="{ 'bg-primary/10 text-primary': companionSettings.enabled }"
          :title="companionSettings.enabled ? `Focus companion (${companionSettings.name}) active` : 'Enable focus companion'"
          :aria-pressed="companionSettings.enabled"
          aria-label="Toggle focus companion"
        >
          <Icon name="material-symbols:pets" class="text-[18px]" aria-hidden="true" />
          <span
            v-if="companionSettings.enabled"
            class="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-status-online ring-1 ring-surface"
            aria-hidden="true"
          />
        </button>

        <!-- Colour scheme toggle -->
        <button
          @click="toggleColorMode"
          class="p-1.5 min-h-9 min-w-9 text-on-surface-variant hover:bg-surface-container-low hover:text-primary rounded-lg transition-colors flex items-center justify-center"
          :aria-label="isDark ? 'Switch to light theme' : 'Switch to dark theme'"
          :aria-pressed="isDark"
        >
          <Icon :name="isDark ? 'material-symbols:light-mode' : 'material-symbols:dark-mode'" class="text-[18px]" aria-hidden="true" />
        </button>

        <button
          @click="requestNotificationPermission"
          :aria-label="isPermissionGranted ? 'Notifications active' : 'Enable push notifications'"
          :title="isPermissionGranted ? 'Notifications active' : 'Enable push notifications'"
          class="hidden sm:flex p-1.5 min-h-9 min-w-9 text-on-surface-variant hover:bg-surface-container-low rounded-lg transition-colors items-center justify-center relative"
          :class="{ 'text-primary': isPermissionGranted }"
        >
          <Icon :name="isPermissionGranted ? 'material-symbols:notifications-active' : 'material-symbols:notifications'" class="text-[18px]" aria-hidden="true" />
          <span
            v-if="isPermissionGranted"
            class="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-status-online ring-1 ring-surface"
            aria-hidden="true"
          />
        </button>

        <!-- User Profile Avatar Dropdown Trigger -->
        <div ref="profileMenuRef" class="relative ml-0.5">
          <button
            @click.stop="toggleProfileMenu"
            class="flex items-center gap-1 p-0.5 rounded-full hover:bg-surface-container-low transition-all border border-transparent hover:border-surface-variant"
            :class="{ 'bg-surface-container-low border-surface-variant': isProfileMenuOpen }"
            title="Profile Menu"
            aria-label="Profile Menu"
            :aria-expanded="isProfileMenuOpen"
          >
            <UserAvatar :src="authStore.user?.avatarUrl" :name="authStore.user?.name" size="sm" />
          </button>

          <!-- Backdrop overlay for mobile screen click-outside -->
          <div
            v-if="isProfileMenuOpen"
            @click="closeProfileMenu"
            class="fixed inset-0 z-40 md:hidden bg-black/10 backdrop-blur-[1px]"
          />

          <!-- Profile Dropdown Menu -->
          <Transition
            enter-active-class="transition duration-150 ease-out"
            enter-from-class="transform scale-95 opacity-0"
            enter-to-class="transform scale-100 opacity-100"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="transform scale-100 opacity-100"
            leave-to-class="transform scale-95 opacity-0"
          >
            <div
              v-if="isProfileMenuOpen"
              class="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-surface-bright/95 backdrop-blur-xl rounded-2xl border border-surface-variant shadow-2xl z-50 p-4 overflow-hidden"
            >
              <!-- User Info Header -->
              <div class="flex items-center gap-3 pb-3 border-b border-surface-variant">
                <UserAvatar :src="authStore.user?.avatarUrl" :name="authStore.user?.name" size="lg" />
                <div class="flex flex-col min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <h4 class="text-sm font-bold text-on-surface truncate">
                      {{ authStore.user?.name || 'Guest User' }}
                    </h4>
                    <span v-if="authStore.user?.isGuest" class="text-xs px-1.5 py-0.5 bg-primary-fixed text-on-primary-fixed rounded font-bold uppercase shrink-0">
                      GUEST
                    </span>
                  </div>
                  <p class="text-sm text-on-surface-variant truncate mt-0.5">
                    {{ authStore.user?.email || (authStore.user?.isGuest ? 'guest@cognitivelab.local' : 'No email set') }}
                  </p>
                </div>
              </div>

              <!-- Cloud Storage Status Info -->
              <div class="my-2 p-2.5 rounded-xl bg-surface-container-low/70 border border-surface-variant flex items-center justify-between text-sm">
                <div class="flex items-center gap-2">
                  <Icon name="material-symbols:cloud-done" class="text-[18px]" :class="isRedisConnected ? 'text-emerald-500' : 'text-amber-500'" />
                  <span class="font-medium text-on-surface">Upstash Storage</span>
                </div>
                <span class="text-xs font-mono px-2 py-0.5 rounded-full font-bold" :class="isRedisConnected ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'">
                  {{ isRedisConnected ? 'Connected' : 'Offline' }}
                </span>
              </div>

              <!-- Menu Options -->
              <div class="pt-1 space-y-1">
                <button
                  type="button"
                  @click="handleTestPush"
                  :disabled="isTestingPush"
                  class="flex items-center justify-between gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors disabled:opacity-60"
                >
                  <span class="flex items-center gap-3">
                    <Icon name="material-symbols:notifications-active" class="text-[20px] text-primary" aria-hidden="true" />
                    <span>{{ isTestingPush ? 'Mengirim Test...' : 'Test Push Notification' }}</span>
                  </span>
                  <span
                    class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                    :class="isPermissionGranted ? 'bg-status-online-surface text-status-online' : 'bg-surface-container-high text-on-surface-variant'"
                  >
                    {{ isPermissionGranted ? 'On' : 'Off' }}
                  </span>
                </button>
                <button
                  @click="handleLogout"
                  class="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm font-medium text-error hover:bg-error-container/20 transition-colors"
                >
                  <Icon name="material-symbols:logout" class="text-[20px] text-error" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </div>
    </div>
  </header>
</template>
