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
    id: 'quick-capture',
    selector: '[data-tour="quick-capture"]',
    title: 'Tangkap Task Cepat',
    description: 'Ketik task lalu tekan Enter. Klik ikon list di kanan kalau mau paste beberapa baris sekaligus ke Inbox.',
    icon: 'material-symbols:add-task'
  },
  {
    id: 'flow-tabs',
    selector: '[data-tour="flow-tabs"]',
    title: 'Pilah Prioritas & Gesture',
    description: 'Pindah cepat antara Today, Schedule, Inbox, dan Done. Di kartu task: geser kanan untuk selesai, geser kiri untuk hapus.',
    icon: 'material-symbols:swipe'
  },
  {
    id: 'nav-execute',
    selector: '[data-tour="nav-execute"]',
    title: 'Mode Fokus (Execute)',
    description: 'Jalankan timer fokus akurat lengkap dengan ambient sound (Brown/Rain/Drone) & kontrol langsung dari Lock Screen.',
    icon: 'material-symbols:bolt'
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
