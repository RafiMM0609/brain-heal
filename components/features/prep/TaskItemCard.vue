<script setup lang="ts">
import { computed } from 'vue'
import type { QuadrantType, TaskItem } from '~/types/task'

interface Props {
  task: TaskItem
  isCopied?: boolean
  isTouchDevice?: boolean
  isDragging?: boolean
  variant?: QuadrantType
}

const props = withDefaults(defineProps<Props>(), {
  isCopied: false,
  isTouchDevice: false,
  isDragging: false,
  variant: 'inbox'
})

const emit = defineEmits<{
  (e: 'click', task: TaskItem): void
  (e: 'dragstart', event: DragEvent, taskId: string): void
  (e: 'dragend'): void
  (e: 'contextmenu', event: MouseEvent, task: TaskItem): void
  (e: 'focus', task: TaskItem): void
  (e: 'move', taskId: string, target: QuadrantType): void
  (e: 'complete', task: TaskItem): void
  (e: 'delete', taskId: string): void
}>()

const quadrantLabel = computed(() => {
  switch (props.variant) {
    case 'do-first': return 'Do First'
    case 'schedule': return 'Schedule'
    case 'delegate': return 'Delegate'
    case 'eliminate': return 'Eliminate'
    default: return 'Raw Inbox'
  }
})

const cardVariantClasses = computed(() => {
  switch (props.variant) {
    case 'do-first':
      return 'hover:border-error/50'
    case 'schedule':
      return 'hover:border-primary/50'
    case 'delegate':
      return 'hover:border-status-warn/50'
    case 'eliminate':
      return 'hover:border-outline/50 opacity-80'
    default:
      return 'hover:border-primary/40'
  }
})

const textVariantClass = computed(() => {
  if (props.variant === 'eliminate') {
    return 'line-through text-outline'
  }
  return 'font-medium text-on-surface'
})
</script>

<template>
  <div
    :draggable="!isTouchDevice ? 'true' : false"
    @dragstart="emit('dragstart', $event, task.id)"
    @dragend="emit('dragend')"
    @contextmenu.prevent="emit('contextmenu', $event, task)"
    class="task-card bg-surface-container-lowest px-3 py-2 rounded-xl border border-surface-variant shadow-xs flex items-center justify-between gap-2 hover:shadow-sm transition-all duration-150 group active:scale-[0.99]"
    :class="[cardVariantClasses, { 'dragging': isDragging }]"
  >
    <div class="flex items-center gap-2 flex-1 min-w-0">
      <Icon
        name="material-symbols:drag-indicator"
        class="text-outline-variant/60 group-hover:text-outline text-[18px] cursor-grab active:cursor-grabbing shrink-0 hidden sm:block transition-colors"
        aria-hidden="true"
      />
      <button
        type="button"
        @click.stop="emit('complete', task)"
        class="w-4 h-4 rounded-full border-[1.75px] border-outline/60 hover:border-secondary hover:bg-secondary/15 transition-colors shrink-0 flex items-center justify-center"
        :aria-label="`Selesaikan ${task.title}`"
        title="Selesaikan task"
      />
      <button
        type="button"
        @click="emit('click', task)"
        class="text-left text-sm transition-all duration-150 flex-1 min-w-0 flex items-center gap-1.5 cursor-pointer rounded-md min-h-9 py-0.5"
        :aria-label="`${task.title} — open details (${quadrantLabel})`"
      >
        <span class="line-clamp-3 break-words min-w-0 flex-1 leading-snug" :class="textVariantClass">{{ task.title }}</span>
        <span
          v-if="isCopied"
          class="text-xs font-semibold text-primary bg-primary/10 px-1.5 py-0.5 rounded inline-flex items-center gap-1 shrink-0"
        >
          <Icon name="material-symbols:check-circle" class="text-[13px]" aria-hidden="true" /> Copied
        </span>
      </button>
    </div>

    <!-- Compact Icon-Only Actions -->
    <div class="flex items-center gap-1 shrink-0">
      <!-- Promote to Do First (Delegate, Schedule, Inbox, Eliminate) -->
      <button
        v-if="variant !== 'do-first'"
        type="button"
        @click.stop="emit('move', task.id, 'do-first')"
        class="w-7 h-7 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/25 transition-colors flex items-center justify-center"
        title="Pindah ke Do First"
        aria-label="Pindah ke Do First"
      >
        <Icon name="material-symbols:arrow-upward" class="text-[16px]" aria-hidden="true" />
      </button>

      <!-- Focus Mode (Do First & Schedule) -->
      <button
        v-if="variant === 'do-first' || variant === 'schedule'"
        type="button"
        @click.stop="emit('focus', task)"
        class="w-7 h-7 rounded-lg bg-primary text-on-primary hover:bg-primary-container transition-colors flex items-center justify-center shadow-xs"
        title="Mulai Focus Mode"
        aria-label="Mulai Focus Mode"
      >
        <Icon name="material-symbols:bolt" class="text-[16px]" aria-hidden="true" />
      </button>

      <!-- Move down to Delegate (Do First & Inbox) -->
      <button
        v-if="variant === 'do-first' || variant === 'inbox'"
        type="button"
        @click.stop="emit('move', task.id, 'delegate')"
        class="w-7 h-7 rounded-lg text-on-surface-variant hover:text-status-warn hover:bg-status-warn-surface transition-colors flex items-center justify-center"
        title="Pindah ke Delegate"
        aria-label="Pindah ke Delegate"
      >
        <Icon name="material-symbols:arrow-downward" class="text-[16px]" aria-hidden="true" />
      </button>

      <!-- Move to Schedule / Later (Delegate, Inbox, Eliminate) -->
      <button
        v-if="variant === 'delegate' || variant === 'inbox' || variant === 'eliminate'"
        type="button"
        @click.stop="emit('move', task.id, 'schedule')"
        class="w-7 h-7 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors flex items-center justify-center"
        title="Geser ke Schedule (Later)"
        aria-label="Geser ke Schedule"
      >
        <Icon name="material-symbols:schedule" class="text-[16px]" aria-hidden="true" />
      </button>

      <!-- Delete -->
      <button
        type="button"
        @click.stop="emit('delete', task.id)"
        class="w-7 h-7 rounded-lg text-outline hover:text-error hover:bg-error-container/25 transition-colors flex items-center justify-center"
        title="Hapus task"
        aria-label="Hapus task"
      >
        <Icon name="material-symbols:delete-outline" class="text-[17px]" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
