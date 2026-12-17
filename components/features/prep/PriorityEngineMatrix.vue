<script setup lang="ts">
import { useTaskStore } from '~/stores/useTaskStore'
import { useFocusStore } from '~/stores/useFocusStore'
import { useDistractionStore } from '~/stores/useDistractionStore'
import { useAuthStore } from '~/stores/useAuthStore'
import { useProductTour } from '~/composables/useProductTour'
import { useMicroDelight } from '~/composables/useMicroDelight'
import { useStudyProgression } from '~/composables/useStudyProgression'
import { useToast } from '~/composables/useToast'
import { useSwipeModal } from '~/composables/useSwipeModal'
import { useTaskDetailModal } from '~/composables/useTaskDetailModal'
import { useTaskDragDrop } from '~/composables/useTaskDragDrop'
import { useTaskActions } from '~/composables/useTaskActions'
import type { QuadrantType, TaskItem } from '~/types/task'
import AppModal from '~/components/ui/AppModal.vue'
import TaskContextMenu from '~/components/ui/TaskContextMenu.vue'
import TaskItemCard from '~/components/features/prep/TaskItemCard.vue'
import TaskListSkeleton from '~/components/ui/TaskListSkeleton.vue'
import InlineFocusCard from '~/components/features/focus/InlineFocusCard.vue'

type FlowTab = 'today' | 'schedule' | 'inbox' | 'done'

interface FlowSection {
  key: QuadrantType
  title: string
  hint?: string
  dotClass: string
  emptyText: string
  tasks: TaskItem[]
}

const taskStore = useTaskStore()
const focusStore = useFocusStore()
const distractionStore = useDistractionStore()
const authStore = useAuthStore()
const { maybeStartForNewUser } = useProductTour()
const { playAddSound, playComboSound, spawnParticleBurst } = useMicroDelight()
const { todayXp, level: studyLevel, rankTitle, awardTaskXp } = useStudyProgression()
const { showToast } = useToast()
const { openSwipeModal } = useSwipeModal()
const { openTaskDetail } = useTaskDetailModal()
const { deleteTaskWithUndo } = useTaskActions()

const {
  draggedTaskId,
  activeDragOverQuadrant,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  wasJustDragged
} = useTaskDragDrop()

const activeTab = ref<FlowTab>('today')
const quickAddInput = ref('')
const showBatchInput = ref(false)
const batchInput = ref('')
const isBoardMenuOpen = ref(false)
const showEliminate = ref(false)
const showClearConfirm = ref(false)
const boardTriggerRef = ref<HTMLButtonElement | null>(null)
const boardPopoverRef = ref<HTMLElement | null>(null)
const boardPopoverStyle = ref<Record<string, string>>({})
const isTouchDevice = ref(false)
const lastPointerOrigin = ref<{ x: number; y: number } | null>(null)

const STUDY_STARTER_MISSIONS = [
  { title: 'Review materi 15 menit', icon: 'material-symbols:notes' },
  { title: 'Kerjakan 5 soal latihan', icon: 'material-symbols:psychology' },
  { title: 'Tulis ringkasan 1 halaman', icon: 'material-symbols:edit-note' }
] as const

function captureInteractionOrigin(event: PointerEvent) {
  lastPointerOrigin.value = { x: event.clientX, y: event.clientY }
}

async function handleAddStarterMission(title: string) {
  playAddSound()
  await taskStore.addTask(title, 'do-first')
  showToast(`Misi ditambahkan: ${title}`)
}

const todayCount = computed(() => taskStore.doFirstTasks.length + taskStore.delegateTasks.length)
const pendingDistractions = computed(() =>
  distractionStore.distractions.filter(d => !d.convertedToTask)
)
const inboxTotalCount = computed(() => taskStore.rawInbox.length + pendingDistractions.value.length)

const flowTabs = computed<Array<{ id: FlowTab; label: string; icon: string; count: number }>>(() => [
  { id: 'today', label: 'Today', icon: 'material-symbols:today', count: todayCount.value },
  { id: 'schedule', label: 'Later', icon: 'material-symbols:schedule', count: taskStore.scheduleTasks.length },
  { id: 'inbox', label: 'Inbox', icon: 'material-symbols:inbox', count: inboxTotalCount.value },
  { id: 'done', label: 'Done', icon: 'material-symbols:task-alt', count: taskStore.completedTasks.length }
])

const quickAddTarget = computed<QuadrantType>(() => {
  if (activeTab.value === 'schedule') return 'schedule'
  if (activeTab.value === 'inbox') return 'inbox'
  return 'do-first'
})

const quickAddPlaceholder = computed(() => {
  if (activeTab.value === 'schedule') return 'Tambah task ke Schedule... (Enter)'
  if (activeTab.value === 'inbox') return 'Tambah task ke Raw Inbox... (Enter)'
  return 'Tambah task ke Do First... (Enter)'
})

const activeSections = computed<FlowSection[]>(() => {
  if (activeTab.value === 'schedule') {
    return [
      {
        key: 'schedule',
        title: 'Schedule (Dikerjakan Nanti)',
        dotClass: 'bg-primary',
        emptyText: 'Schedule kosong. Geser task yang dikerjakan nanti ke sini.',
        tasks: taskStore.scheduleTasks
      }
    ]
  }

  if (activeTab.value === 'inbox') {
    return [
      {
        key: 'inbox',
        title: 'Raw Inbox',
        dotClass: 'bg-outline',
        emptyText: 'Inbox bersih. Semua task sudah disortir.',
        tasks: taskStore.rawInbox
      }
    ]
  }

  const sections: FlowSection[] = [
    {
      key: 'do-first',
      title: 'Do First',
      hint: 'Urgent & High Impact',
      dotClass: 'bg-error',
      emptyText: 'Tidak ada task Do First. Tambah di atas atau geser dari Schedule.',
      tasks: taskStore.doFirstTasks
    },
    {
      key: 'delegate',
      title: 'Delegate',
      hint: 'Handoff',
      dotClass: 'bg-status-warn',
      emptyText: 'Tidak ada task delegate',
      tasks: taskStore.delegateTasks
    }
  ]

  if (showEliminate.value && taskStore.eliminateTasks.length > 0) {
    sections.push({
      key: 'eliminate',
      title: 'Eliminate',
      dotClass: 'bg-outline',
      emptyText: '',
      tasks: taskStore.eliminateTasks
    })
  }

  return sections
})

function positionBoardPopover() {
  const trigger = boardTriggerRef.value
  if (!trigger || typeof window === 'undefined') return
  const rect = trigger.getBoundingClientRect()
  const rightOffset = Math.max(12, window.innerWidth - rect.right)
  boardPopoverStyle.value = {
    top: `${Math.round(rect.bottom + 6)}px`,
    right: `${Math.round(rightOffset)}px`,
    left: 'auto',
    bottom: 'auto'
  }
}

function onBoardMenuBeforeToggle(event: Event) {
  const toggleEvent = event as ToggleEvent
  if (toggleEvent.newState === 'open') {
    positionBoardPopover()
  }
}

function onBoardMenuToggle(event: Event) {
  const toggleEvent = event as ToggleEvent
  isBoardMenuOpen.value = toggleEvent.newState === 'open'
}

function closeBoardMenu() {
  const popoverEl = boardPopoverRef.value as (HTMLElement & { hidePopover?: () => void }) | null
  if (popoverEl && typeof popoverEl.hidePopover === 'function') {
    try {
      popoverEl.hidePopover()
    } catch {
      // Popover may already be closed
    }
  }
  isBoardMenuOpen.value = false
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    isTouchDevice.value = 'ontouchstart' in window || navigator.maxTouchPoints > 0
    if (authStore.user) {
      maybeStartForNewUser()
    }
  }
})

watch(
  () => authStore.user,
  (user) => {
    if (user) {
      maybeStartForNewUser()
    }
  }
)

function handleTaskClick(task: TaskItem) {
  if (wasJustDragged()) return
  openTaskDetail(task)
}

function handleDrop(event: DragEvent, targetQuadrant: QuadrantType) {
  onDrop(event, targetQuadrant, (taskId, quadrant) => {
    taskStore.moveTask(taskId, quadrant)
  })
}

async function handleQuickAdd() {
  const title = quickAddInput.value.trim()
  if (!title) return
  quickAddInput.value = ''
  playAddSound()
  await taskStore.addTask(title, quickAddTarget.value)
}

async function handleBatchSubmit() {
  const lines = batchInput.value
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)

  if (lines.length === 0) return

  for (const line of lines) {
    await taskStore.addTask(line, 'inbox')
  }

  batchInput.value = ''
  showBatchInput.value = false
  activeTab.value = 'inbox'
  showToast(`${lines.length} task masuk ke Raw Inbox`)
}

function handleMoveTask(taskId: string, target: QuadrantType) {
  taskStore.moveTask(taskId, target)
}

async function handleCompleteTask(task: TaskItem, event?: MouseEvent) {
  const origin = event
    ? { x: event.clientX, y: event.clientY }
    : (lastPointerOrigin.value ?? undefined)
  const result = awardTaskXp(origin)
  playComboSound(result.comboCount)
  spawnParticleBurst(origin)
  await taskStore.toggleTaskComplete(task.id)
  if (result.leveledUp) {
    showToast(`Level Up! Lv.${result.newLevel} ${result.newRankTitle} (+${result.gainedXp} XP)`)
  } else if (result.comboCount >= 2) {
    showToast(`Task selesai! +${result.gainedXp} XP (Combo x${result.multiplier})`)
  } else {
    showToast(`Task selesai! +${result.gainedXp} XP`)
  }
}

async function handleRestoreTask(task: TaskItem) {
  await taskStore.toggleTaskComplete(task.id)
  showToast('Task dikembalikan ke board')
}

async function handleConvertDistraction(id: string) {
  await distractionStore.convertToTask(id)
  showToast('Dipindahkan ke Raw Inbox')
}

async function handleDeleteDistraction(id: string) {
  await distractionStore.deleteDistraction(id)
  showToast('Distraction dihapus')
}

function startFocusOnTask(task: TaskItem) {
  focusStore.setFocusTask(task.id, task.title)
  showToast(`Fokus: ${task.title}`)
  if (typeof document !== 'undefined') {
    document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

function toggleEliminateSection() {
  showEliminate.value = !showEliminate.value
  closeBoardMenu()
}

function requestClearAll() {
  closeBoardMenu()
  showClearConfirm.value = true
}

async function confirmClearAll() {
  showClearConfirm.value = false
  const previous = [...taskStore.tasks]
  await taskStore.clearAllTasks()
  if (taskStore.tasks.length === 0) {
    showToast('All tasks deleted')
  } else {
    showToast('Could not delete tasks. Please try again.', 'error')
    taskStore.tasks = previous
  }
}

// Context menu state
const contextMenuShow = ref(false)
const contextMenuX = ref(0)
const contextMenuY = ref(0)
const selectedTask = ref<TaskItem | null>(null)

function onTaskContextMenu(event: MouseEvent, task: TaskItem) {
  event.preventDefault()
  event.stopPropagation()
  selectedTask.value = task
  contextMenuX.value = event.clientX
  contextMenuY.value = event.clientY
  contextMenuShow.value = true
}

function handleContextMove(targetQuadrant: QuadrantType) {
  if (selectedTask.value) {
    taskStore.moveTask(selectedTask.value.id, targetQuadrant)
  }
}

function handleContextFocus() {
  if (selectedTask.value) {
    startFocusOnTask(selectedTask.value)
  }
}

function handleContextDelete() {
  if (selectedTask.value) {
    deleteTaskWithUndo(selectedTask.value.id)
  }
}

function handleContextDetail() {
  if (selectedTask.value) {
    openTaskDetail(selectedTask.value)
  }
}

function handleContextComplete() {
  if (selectedTask.value) {
    focusStore.openMentalClosure({
      id: selectedTask.value.id,
      title: selectedTask.value.title
    })
  }
}
</script>

<template>
  <div class="flex flex-col gap-4 w-full min-w-0">
    <!-- Inline Linear-Style Focus Card (One-Screen Flow) -->
    <InlineFocusCard />

    <!-- Linear Underline Tabs + Swipe + Board Menu -->
    <div data-tour="flow-tabs" class="flex items-center justify-between gap-2 border-b border-surface-variant">
      <div class="flex items-center gap-3 sm:gap-4 overflow-x-auto -mb-px" role="tablist" aria-label="Task buckets">
        <button
          v-for="tab in flowTabs"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.id"
          :aria-label="`${tab.label} (${tab.count})`"
          :title="tab.label"
          @click="activeTab = tab.id"
          class="inline-flex items-center gap-1.5 pb-2.5 pt-1 text-xs font-bold border-b-2 transition-colors whitespace-nowrap"
          :class="activeTab === tab.id
            ? 'border-on-surface text-on-surface'
            : 'border-transparent text-on-surface-variant hover:text-on-surface'"
        >
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.count > 0"
            class="text-[11px] font-mono"
            :class="activeTab === tab.id ? 'text-on-surface-variant' : 'text-outline'"
          >
            {{ tab.count }}
          </span>
        </button>
      </div>

      <div class="flex items-center gap-1 pb-1.5 shrink-0">
        <button
          v-if="taskStore.rawInbox.length > 0"
          type="button"
          @click="openSwipeModal()"
          class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-container-high text-on-surface hover:bg-surface-container-highest text-[11px] font-bold transition-colors"
          title="Buka Swipe Priority Mode"
        >
          <Icon name="material-symbols:swipe" class="text-[15px]" aria-hidden="true" />
          <span>Swipe</span>
        </button>

        <div class="relative">
          <button
            ref="boardTriggerRef"
            type="button"
            popovertarget="board-options-popover"
            class="w-8 h-8 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high flex items-center justify-center transition-colors"
            :class="{ 'bg-surface-container-high text-on-surface': isBoardMenuOpen }"
            title="Opsi Board"
            aria-label="Opsi Board"
            aria-haspopup="menu"
            :aria-expanded="isBoardMenuOpen"
          >
            <Icon name="material-symbols:more-horiz" class="text-[19px]" aria-hidden="true" />
          </button>

          <div
            id="board-options-popover"
            ref="boardPopoverRef"
            popover="auto"
            role="menu"
            :style="boardPopoverStyle"
            @beforetoggle="onBoardMenuBeforeToggle"
            @toggle="onBoardMenuToggle"
            class="native-popover m-0 fixed w-48 bg-surface-bright border border-surface-variant rounded-xl shadow-xl py-1.5 text-xs text-on-surface"
          >
            <button
              v-if="taskStore.eliminateTasks.length > 0"
              type="button"
              role="menuitem"
              @click="toggleEliminateSection"
              class="w-full px-3 py-2 text-left text-on-surface hover:bg-surface-container-low flex items-center justify-between"
            >
              <span>{{ showEliminate ? 'Sembunyikan Eliminate' : 'Lihat Eliminate' }}</span>
              <span class="text-outline">{{ taskStore.eliminateTasks.length }}</span>
            </button>
            <button
              v-if="taskStore.tasks.length > 0"
              type="button"
              role="menuitem"
              @click="requestClearAll"
              class="w-full px-3 py-2 text-left text-error hover:bg-error-container/20 flex items-center gap-2 font-medium"
            >
              <Icon name="material-symbols:delete-sweep" class="text-[16px]" aria-hidden="true" />
              <span>Clear All Tasks</span>
            </button>
            <div v-if="taskStore.tasks.length === 0" class="px-3 py-2 text-outline">
              Tidak ada aksi tersedia
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Done Tab View -->
    <div v-if="activeTab === 'done'" class="space-y-2">
      <div class="flex items-center justify-between px-1 mb-1">
        <div class="flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-secondary shrink-0" />
          <h2 class="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
            Completed Tasks · {{ taskStore.completedTasks.length }}
          </h2>
        </div>
      </div>

      <div
        v-for="task in taskStore.completedTasks"
        :key="task.id"
        class="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-surface-container-low border border-surface-variant"
      >
        <div class="flex items-center gap-2.5 min-w-0 flex-1">
          <Icon name="material-symbols:check-circle" class="text-[18px] text-secondary shrink-0" aria-hidden="true" />
          <span class="text-sm text-on-surface-variant line-through truncate">{{ task.title }}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            @click="handleRestoreTask(task)"
            class="px-2.5 py-1 rounded-lg text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
            title="Kembalikan ke board"
          >
            Restore
          </button>
          <button
            type="button"
            @click="deleteTaskWithUndo(task.id)"
            class="w-7 h-7 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error-container/20 transition-colors"
            title="Hapus task"
            aria-label="Hapus task"
          >
            <Icon name="material-symbols:delete-outline" class="text-[17px]" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        v-if="taskStore.completedTasks.length === 0"
        class="text-center text-outline text-xs py-6 border border-dashed border-surface-variant rounded-xl"
      >
        Belum ada task yang diselesaikan. Centang task di tab Today kalau sudah kelar!
      </div>
    </div>

    <!-- Active Flow Sections (softens slightly while actively focusing so eyes lock on timer) -->
    <div
      v-else
      @pointerdown.capture="captureInteractionOrigin"
      class="space-y-5 transition-opacity duration-300"
      :class="focusStore.isRunning ? 'opacity-80 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'"
    >
      <!-- Parked Distractions (captured during focus sessions) -->
      <section
        v-if="activeTab === 'inbox' && pendingDistractions.length > 0"
        class="rounded-xl p-3 bg-primary/5 border border-primary/20 space-y-2"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <Icon name="material-symbols:psychology-alt" class="text-[16px] text-primary shrink-0" aria-hidden="true" />
            <h2 class="text-[11px] font-bold uppercase tracking-wider text-primary">
              Parked Distractions · {{ pendingDistractions.length }}
            </h2>
          </div>
          <span class="text-[11px] text-on-surface-variant">Hasil dump saat fokus</span>
        </div>

        <div class="space-y-1.5">
          <div
            v-for="item in pendingDistractions"
            :key="item.id"
            class="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface-bright border border-surface-variant"
          >
            <span class="text-sm text-on-surface break-words min-w-0 flex-1">{{ item.content }}</span>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                @click="handleConvertDistraction(item.id)"
                class="px-2 py-1 rounded-md text-xs font-semibold bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                title="Jadikan task di Inbox"
              >
                → Task
              </button>
              <button
                type="button"
                @click="handleDeleteDistraction(item.id)"
                class="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error-container/20 transition-colors"
                title="Buang distraction"
                aria-label="Buang distraction"
              >
                <Icon name="material-symbols:close" class="text-[16px]" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <section
        v-for="section in activeSections"
        :key="section.key"
        class="matrix-quadrant rounded-xl p-1 -m-1 transition-colors"
        :class="[
          { 'drag-over': activeDragOverQuadrant === section.key },
          section.key === 'eliminate' ? 'pt-3 border-t border-surface-variant rounded-none' : ''
        ]"
        @dragover="onDragOver($event, section.key)"
        @dragleave="onDragLeave(section.key)"
        @drop="handleDrop($event, section.key)"
      >
        <div class="flex items-center justify-between mb-2.5 px-1">
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full shrink-0" :class="section.dotClass" />
            <h2 class="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              {{ section.title }} · {{ section.tasks.length }}
            </h2>
          </div>
          <span v-if="section.hint" class="text-[11px] text-outline hidden sm:inline">{{ section.hint }}</span>
          <button
            v-else-if="section.key === 'eliminate'"
            type="button"
            @click="showEliminate = false"
            class="text-[11px] text-outline hover:text-on-surface"
          >
            Tutup
          </button>
        </div>

        <div class="divide-y divide-surface-variant/60">
          <TaskListSkeleton v-if="taskStore.isLoading && section.tasks.length === 0" :rows="3" />

          <TaskItemCard
            v-for="task in section.tasks"
            :key="task.id"
            :task="task"
            :variant="section.key"
            :is-touch-device="isTouchDevice"
            :is-dragging="draggedTaskId === task.id"
            :is-active-focus="focusStore.activeTaskId === task.id"
            @click="handleTaskClick"
            @dragstart="onDragStart"
            @dragend="onDragEnd"
            @contextmenu="onTaskContextMenu"
            @focus="startFocusOnTask"
            @move="handleMoveTask"
            @complete="handleCompleteTask"
            @delete="deleteTaskWithUndo"
          />

          <div
            v-if="!taskStore.isLoading && section.tasks.length === 0 && section.key === 'do-first' && taskStore.todayCompletedCount > 0"
            class="zeroman-edge text-center py-5 px-4 rounded-2xl bg-surface-container-low border border-primary/30 flex flex-col items-center gap-2"
          >
            <Icon name="material-symbols:task-alt" class="text-[24px] text-status-online" aria-hidden="true" />
            <p class="text-sm font-bold text-on-surface">
              Do First Clear!
            </p>
            <p class="text-xs text-on-surface-variant">
              {{ taskStore.todayCompletedCount }} task kelar hari ini. Mantap!
            </p>
            <div class="combo-pop inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/12 border border-primary/25 text-[11px] font-bold">
              <span class="font-mono text-primary">+{{ todayXp }} XP hari ini</span>
              <span class="text-outline" aria-hidden="true">·</span>
              <span class="text-on-surface">Lv.{{ studyLevel }} {{ rankTitle }}</span>
            </div>
          </div>
          <div
            v-else-if="!taskStore.isLoading && section.tasks.length === 0 && section.key === 'do-first' && taskStore.todayCompletedCount === 0"
            class="zeroman-edge p-4 rounded-2xl bg-surface-container-low border border-surface-variant space-y-3"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="space-y-0.5">
                <p class="text-sm font-bold text-on-surface flex items-center gap-1.5">
                  <Icon name="material-symbols:bolt" class="text-[16px] text-primary shrink-0" aria-hidden="true" />
                  <span>Mulai Sesi Belajar</span>
                </p>
                <p class="text-xs text-on-surface-variant">
                  Pilih 1 misi cepat untuk mulai raih XP hari ini, atau ketik targetmu di bawah.
                </p>
              </div>
              <span class="px-2 py-0.5 rounded-full bg-primary/12 border border-primary/25 text-[10px] font-mono font-bold text-primary shrink-0">
                1-Tap
              </span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="mission in STUDY_STARTER_MISSIONS"
                :key="mission.title"
                type="button"
                @click="handleAddStarterMission(mission.title)"
                class="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 rounded-xl bg-surface-bright border border-surface-variant hover:border-primary/50 hover:bg-primary/10 active:scale-[0.98] text-xs font-semibold text-on-surface transition-all text-left"
              >
                <Icon :name="mission.icon" class="text-[15px] text-primary shrink-0" aria-hidden="true" />
                <span>{{ mission.title }}</span>
                <Icon name="material-symbols:add" class="text-[14px] text-outline shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div
            v-else-if="!taskStore.isLoading && section.tasks.length === 0"
            class="text-center text-outline text-xs py-6 border border-dashed border-surface-variant rounded-xl"
          >
            {{ section.emptyText }}
          </div>
        </div>
      </section>
    </div>

    <!-- Thumb-Zone Quick Add & Dump Composer (Fixed above bottom tab bar on mobile, inline on desktop) -->
    <div
      data-tour="quick-capture"
      class="fixed bottom-[calc(3.45rem+env(safe-area-inset-bottom,0px))] inset-x-0 z-20 px-3.5 py-2 bg-background/95 border-t border-surface-variant/70 md:static md:p-0 md:bg-transparent md:border-none"
    >
      <div class="max-w-3xl mx-auto bg-surface-container-low border border-surface-variant rounded-xl px-2.5 py-1.5 focus-within:border-on-surface/50 transition-colors">
        <div class="flex items-center gap-1.5">
          <input
            v-model="quickAddInput"
            @keydown.enter="handleQuickAdd"
            type="text"
            enterkeyhint="done"
            :placeholder="quickAddPlaceholder"
            aria-label="Quick add task"
            class="flex-1 min-w-0 bg-transparent border-none outline-none px-1.5 py-1 text-base text-on-surface placeholder:text-outline"
          />
          <button
            type="button"
            @click="focusStore.openDistractionDump()"
            class="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors shrink-0"
            title="Instant Distraction Dump (Alt+D)"
            aria-label="Capture a distraction"
          >
            <Icon name="material-symbols:edit-note" class="text-[19px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            @click="showBatchInput = !showBatchInput"
            class="w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0"
            :class="showBatchInput ? 'bg-surface-container-highest text-on-surface' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'"
            title="Paste beberapa baris sekaligus (Batch)"
            aria-label="Toggle Batch Input"
          >
            <Icon name="material-symbols:playlist-add" class="text-[19px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            @click="handleQuickAdd"
            :disabled="!quickAddInput.trim()"
            class="h-8 px-3 rounded-lg bg-on-surface text-background text-xs font-bold hover:opacity-90 disabled:opacity-35 transition-all shrink-0"
            title="Tambah task"
            aria-label="Tambah task"
          >
            Add
          </button>
        </div>

        <!-- Expandable Batch / Rapid Input Area -->
        <div v-if="showBatchInput" class="mt-2 pt-2 border-t border-surface-variant space-y-2">
          <textarea
            v-model="batchInput"
            rows="3"
            placeholder="Paste beberapa baris sekaligus (1 baris = 1 task) lalu masuk ke Raw Inbox..."
            class="w-full bg-transparent border-none outline-none resize-y text-base text-on-surface placeholder:text-outline px-1"
          />
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs text-on-surface-variant">Otomatis masuk ke Raw Inbox</span>
            <button
              type="button"
              @click="handleBatchSubmit"
              class="px-3 py-1.5 rounded-lg bg-on-surface text-background text-xs font-bold hover:opacity-90 transition-opacity"
            >
              Dump ke Inbox
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Floating Right-Click Context Menu -->
    <TaskContextMenu
      :show="contextMenuShow"
      :x="contextMenuX"
      :y="contextMenuY"
      :task="selectedTask"
      @close="contextMenuShow = false"
      @move="handleContextMove"
      @focus="handleContextFocus"
      @detail="handleContextDetail"
      @complete="handleContextComplete"
      @delete="handleContextDelete"
    />

    <!-- Confirmation for the destructive "Clear All" action -->
    <AppModal
      :isOpen="showClearConfirm"
      title="Delete all tasks?"
      @close="showClearConfirm = false"
    >
      <div class="space-y-4">
        <p class="text-body-md text-on-surface-variant">
          This removes all {{ taskStore.tasks.length }} tasks from every quadrant, including the Raw Inbox. This cannot be undone.
        </p>
        <div class="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-1">
          <button
            type="button"
            @click="showClearConfirm = false"
            class="min-h-12 sm:min-h-0 px-4 py-2.5 rounded-xl border border-surface-variant text-on-surface-variant font-semibold text-sm hover:bg-surface-container-low transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            data-autofocus
            @click="confirmClearAll"
            class="min-h-12 sm:min-h-0 px-4 py-2.5 rounded-xl bg-error text-on-error font-bold text-sm hover:opacity-90 transition-opacity"
          >
            Delete all tasks
          </button>
        </div>
      </div>
    </AppModal>
  </div>
</template>

<style scoped>
.native-popover {
  opacity: 0;
  transform: scale(0.96) translateY(-4px);
  transition: opacity 140ms ease-out, transform 140ms ease-out, overlay 140ms allow-discrete, display 140ms allow-discrete;
}

.native-popover:popover-open {
  opacity: 1;
  transform: scale(1) translateY(0);
}

@starting-style {
  .native-popover:popover-open {
    opacity: 0;
    transform: scale(0.96) translateY(-4px);
  }
}
</style>
