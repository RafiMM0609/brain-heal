import { ref, computed } from 'vue'

export interface TourStep {
  id: string
  selector: string
  title: string
  description: string
  icon: string
}

const TOUR_STORAGE_KEY = 'neuralflow_product_tour_done_v1'

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'inline-focus',
    selector: '[data-tour="inline-focus"]',
    title: 'One-Screen Focus Timer',
    description: 'Langsung mulai fokus dari layar utama tanpa pindah tab. Pilih durasi 25m/15m/5m, tap Start, atau klik ↗ untuk layar penuh.',
    icon: 'material-symbols:bolt'
  },
  {
    id: 'flow-tabs',
    selector: '[data-tour="flow-tabs"]',
    title: 'Pilah Prioritas & Gesture',
    description: 'Pindah cepat antara Today, Later, Inbox, dan Done. Di daftar task: geser kanan selesai, geser kiri hapus, tap judul untuk pindah kategori.',
    icon: 'material-symbols:swipe'
  },
  {
    id: 'quick-capture',
    selector: '[data-tour="quick-capture"]',
    title: 'Tambah Task & Dump di Jempol',
    description: 'Ketik task lalu Add, klik ikon catatan untuk Instant Dump saat fokus, atau ikon list untuk paste banyak baris sekaligus.',
    icon: 'material-symbols:add-task'
  },
  {
    id: 'nav-share',
    selector: '[data-tour="nav-share"]',
    title: 'Clipboard Lintas Device',
    description: 'Kirim teks, link, dan screenshot antar HP & laptop dalam 1 klik tombol Paste.',
    icon: 'material-symbols:content-paste-go'
  }
] as const

const isTourActive = ref(false)
const currentStepIndex = ref(0)

function hasCompletedTour(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return localStorage.getItem(TOUR_STORAGE_KEY) === '1'
  } catch {
    return true
  }
}

function markTourCompleted() {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(TOUR_STORAGE_KEY, '1')
  } catch {
    // Ignore storage errors in private browsing.
  }
}

export function findVisibleTourTarget(selector: string): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector))
  for (const el of nodes) {
    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      return el
    }
  }
  return null
}

export function useProductTour() {
  const currentStep = computed(() => TOUR_STEPS[currentStepIndex.value] ?? null)
  const totalSteps = TOUR_STEPS.length

  function startTour() {
    currentStepIndex.value = 0
    isTourActive.value = true
  }

  function maybeStartForNewUser() {
    if (isTourActive.value || hasCompletedTour()) return
    // Wait briefly so the board & nav finish rendering their layout rects
    setTimeout(() => {
      if (isTourActive.value || hasCompletedTour()) return
      if (findVisibleTourTarget(TOUR_STEPS[0].selector)) {
        startTour()
      }
    }, 350)
  }

  function nextStep() {
    if (currentStepIndex.value < totalSteps - 1) {
      currentStepIndex.value += 1
    } else {
      finishTour()
    }
  }

  function prevStep() {
    if (currentStepIndex.value > 0) {
      currentStepIndex.value -= 1
    }
  }

  function finishTour() {
    isTourActive.value = false
    markTourCompleted()
  }

  function skipTour() {
    isTourActive.value = false
    markTourCompleted()
  }

  return {
    steps: TOUR_STEPS,
    isTourActive,
    currentStepIndex,
    currentStep,
    totalSteps,
    startTour,
    maybeStartForNewUser,
    nextStep,
    prevStep,
    finishTour,
    skipTour
  }
}
