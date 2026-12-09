<script setup lang="ts">
import { useTaskStore } from '~/stores/useTaskStore'
import { useFocusStore } from '~/stores/useFocusStore'
import { useDistractionStore } from '~/stores/useDistractionStore'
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

type FlowTab = 'today' | 'schedule' | 'inbox' | 'done'

interface FlowSection {
  key: QuadrantType
  title: string
  hint?: string
  dotClass: string
  emptyText: string
  tasks: TaskItem[]
}

const router = useRouter()
const taskStore = useTaskStore()
const focusStore = useFocusStore()
const distractionStore = useDistractionStore()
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
const showQuickStart = ref(false)
const QUICK_START_KEY = 'neuralflow_quickstart_dismissed'

function dismissQuickStart() {
  showQuickStart.value = false
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(QUICK_START_KEY, '1')
    } catch {
      // Ignore storage errors.
    }
  }
}

const todayCount = computed(() => taskStore.doFirstTasks.length + taskStore.delegateTasks.length)
const pendingDistractions = computed(() =>
  distractionStore.distractions.filter(d => !d.convertedToTask)
)
const inboxTotalCount = computed(() => taskStore.rawInbox.length + pendingDistractions.value.length)

const flowTabs = computed<Array<{ id: FlowTab; label: string; icon: string; count: number }>>(() => [
  { id: 'today', label: 'Today', icon: 'material-symbols:today', count: todayCount.value },
  { id: 'schedule', label: 'Schedule', icon: 'material-symbols:schedule', count: taskStore.scheduleTasks.length },
  { id: 'inbox', label: 'Inbox', icon: 'material-symbols:inbox', count: inboxTotalCount.value },
  { id: 'done', label: 'Done', icon: 'material-symbols:task-alt', count: taskStore.completedTasks.length }
])

const showDailySummary = computed(() =>
  taskStore.completedTasks.length > 0 || focusStore.todayFocusMinutes > 0
)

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
    try {
      showQuickStart.value = localStorage.getItem(QUICK_START_KEY) !== '1'
    } catch {
      showQuickStart.value = false
    }
  }
})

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

async function handleCompleteTask(task: TaskItem) {
  await taskStore.toggleTaskComplete(task.id)
  showToast('Task selesai!')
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
  router.push('/execute')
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
    <!-- Unified Quick Capture Bar (replaces separate Rapid Input tab) -->
    <div class="bg-surface-container-lowest border border-surface-variant rounded-xl px-3 py-2 shadow-xs focus-within:border-primary transition-colors">
      <div class="flex items-center gap-2">
        <Icon name="material-symbols:add" class="text-outline text-[20px] shrink-0" aria-hidden="true" />
        <input
          v-model="quickAddInput"
          @keydown.enter="handleQuickAdd"
          type="text"
          enterkeyhint="done"
          :placeholder="quickAddPlaceholder"
          aria-label="Quick add task"
          class="flex-1 min-w-0 bg-transparent border-none outline-none text-base text-on-surface placeholder:text-outline"
        />
        <button
          type="button"
          @click="showBatchInput = !showBatchInput"
          class="w-8 h-8 rounded-lg flex items-center justify-center transition-colors shrink-0"
          :class="showBatchInput ? 'bg-primary/15 text-primary' : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high'"
          title="Paste beberapa baris sekaligus (Rapid Input)"
          aria-label="Toggle Batch Input"
        >
          <Icon name="material-symbols:playlist-add" class="text-[19px]" aria-hidden="true" />
        </button>
        <button
          type="button"
          @click="handleQuickAdd"
          class="w-8 h-8 rounded-lg bg-primary text-on-primary hover:bg-primary-container flex items-center justify-center transition-colors shrink-0 shadow-xs"
          title="Tambah task"
          aria-label="Tambah task"
        >
          <Icon name="material-symbols:arrow-forward" class="text-[17px]" aria-hidden="true" />
        </button>
      </div>

      <!-- Expandable Batch / Rapid Input Area -->
      <div v-if="showBatchInput" class="mt-2 pt-2.5 border-t border-surface-variant space-y-2">
        <textarea
          v-model="batchInput"
          rows="3"
          placeholder="Paste beberapa baris sekaligus (1 baris = 1 task) lalu masuk ke Raw Inbox untuk di-Swipe..."
          class="w-full bg-transparent border-none outline-none resize-y text-base text-on-surface placeholder:text-outline"
        />
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs text-on-surface-variant">Otomatis masuk ke Raw Inbox</span>
          <button
            type="button"
            @click="handleBatchSubmit"
            class="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors"
          >
            Dump ke Inbox
          </button>
        </div>
      </div>
    </div>

    <!-- 1-Time Dismissible Quick-Start Guide for New Users -->
    <div
      v-if="showQuickStart"
      class="flex items-start sm:items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-primary/8 border border-primary/20 text-xs text-on-surface"
    >
      <div class="flex items-start sm:items-center gap-2 min-w-0">
        <Icon name="material-symbols:tips-and-updates" class="text-[17px] text-primary shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <p class="leading-relaxed">
          <strong class="font-bold text-primary">Mulai cepat:</strong>
          Ketik task di atas → tap <strong class="font-semibold">⚡</strong> buat fokus → geser kanan selesai, geser kiri hapus.
        </p>
      </div>
      <button
        type="button"
        @click="dismissQuickStart"
        class="px-2.5 py-1 rounded-lg bg-primary text-on-primary font-semibold text-xs hover:bg-primary-container transition-colors shrink-0"
      >
        Paham
      </button>
    </div>

    <!-- Compact Daily Progress Strip -->
    <div
      v-if="showDailySummary"
      class="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-secondary/10 border border-secondary/20 text-xs"
    >
      <div class="flex items-center gap-2 text-on-surface font-medium flex-wrap">
        <Icon name="material-symbols:check-circle" class="text-[15px] text-secondary shrink-0" aria-hidden="true" />
        <span>
          <strong class="font-bold">{{ taskStore.completedTasks.length }}</strong> selesai
        </span>
        <span v-if="focusStore.todayFocusMinutes > 0" class="text-outline">·</span>
        <span v-if="focusStore.todayFocusMinutes > 0">
          <strong class="font-bold">{{ focusStore.todayFocusMinutes }}m</strong> fokus hari ini
        </span>
      </div>
      <button
        v-if="activeTab !== 'done' && taskStore.completedTasks.length > 0"
        type="button"
        @click="activeTab = 'done'"
        class="text-secondary font-semibold hover:underline shrink-0"
      >
        Lihat Done
      </button>
    </div>

    <!-- Segmented Flow Tabs + Swipe + Board Menu -->
    <div class="flex items-center justify-between gap-2 border-b border-surface-variant pb-2.5">
      <div class="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Task buckets">
        <button
          v-for="tab in flowTabs"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.id"
          :aria-label="`${tab.label} (${tab.count})`"
          :title="tab.label"
          @click="activeTab = tab.id"
          class="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 min-h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
          :class="activeTab === tab.id
            ? 'bg-surface-container-high text-primary shadow-xs'
            : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'"
        >
          <Icon :name="tab.icon" class="text-[19px] shrink-0" aria-hidden="true" />
          <span
            class="px-1.5 py-0.5 rounded-full text-[11px] leading-none font-bold"
            :class="activeTab === tab.id
              ? 'bg-primary/15 text-primary'
              : 'bg-surface-container text-on-surface-variant'"
          >
            {{ tab.count }}
          </span>
        </button>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <button
          v-if="taskStore.rawInbox.length > 0"
          type="button"
          @click="openSwipeModal()"
          class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 text-xs font-semibold transition-colors"
          title="Buka Swipe Priority Mode"
        >
          <Icon name="material-symbols:swipe" class="text-[16px]" aria-hidden="true" />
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

    <!-- Active Flow Sections -->
    <div v-else class="space-y-5">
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

        <div class="space-y-2">
          <TaskListSkeleton v-if="taskStore.isLoading && section.tasks.length === 0" :rows="3" />

          <TaskItemCard
            v-for="task in section.tasks"
            :key="task.id"
            :task="task"
            :variant="section.key"
            :is-touch-device="isTouchDevice"
            :is-dragging="draggedTaskId === task.id"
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
            v-if="!taskStore.isLoading && section.tasks.length === 0"
            class="text-center text-outline text-xs py-6 border border-dashed border-surface-variant rounded-xl"
          >
            {{ section.emptyText }}
          </div>
        </div>
      </section>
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
