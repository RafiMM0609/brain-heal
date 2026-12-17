<script setup lang="ts">
import { computed, ref } from 'vue'
import type { QuadrantType, TaskItem } from '~/types/task'

interface Props {
  task: TaskItem
  isCopied?: boolean
  isTouchDevice?: boolean
  isDragging?: boolean
  isActiveFocus?: boolean
  variant?: QuadrantType
}

const props = withDefaults(defineProps<Props>(), {
  isCopied: false,
  isTouchDevice: false,
  isDragging: false,
  isActiveFocus: false,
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

const cardRef = ref<HTMLElement | null>(null)
const isSwiping = ref(false)
const swipeOffsetX = ref(0)
const isDismissing = ref(false)

const SWIPE_START_SLOP = 8
const SWIPE_RATIO = 0.35
const SWIPE_MIN_PX = 90
const SWIPE_VELOCITY = 0.45
const SNAP_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

const gesture = {
  tracking: false,
  lockedHorizontal: false,
  pointerId: null as number | null,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastT: 0,
  velocity: 0,
  suppressClickUntil: 0,
  cardWidth: 320
}

function paintCard(x: number, transition: string) {
  swipeOffsetX.value = x
  const el = cardRef.value
  if (!el) return
  el.style.transition = transition
  el.style.transform = x === 0 ? '' : `translateX(${x}px)`
}

function onPointerDown(e: PointerEvent) {
  if (isDismissing.value) return
  if (e.button !== 0 && e.pointerType === 'mouse') return

  const target = e.target as HTMLElement | null
  if (target?.closest('[data-drag-handle]') || target?.closest('[data-task-action]')) {
    return
  }

  gesture.tracking = true
  gesture.lockedHorizontal = false
  gesture.pointerId = e.pointerId
  gesture.startX = e.clientX
  gesture.startY = e.clientY
  gesture.lastX = e.clientX
  gesture.lastT = e.timeStamp
  gesture.velocity = 0
  gesture.cardWidth = cardRef.value?.offsetWidth || 320
}

function onPointerMove(e: PointerEvent) {
  if (!gesture.tracking || e.pointerId !== gesture.pointerId) return

  const dx = e.clientX - gesture.startX
  const dy = e.clientY - gesture.startY

  if (!gesture.lockedHorizontal) {
    if (Math.abs(dy) > SWIPE_START_SLOP && Math.abs(dy) > Math.abs(dx)) {
      gesture.tracking = false
      return
    }
    if (Math.abs(dx) > SWIPE_START_SLOP && Math.abs(dx) > Math.abs(dy)) {
      gesture.lockedHorizontal = true
      isSwiping.value = true
      try {
        cardRef.value?.setPointerCapture(e.pointerId)
      } catch {
        // Pointer capture is optional.
      }
    } else {
      return
    }
  }

  const dt = e.timeStamp - gesture.lastT
  if (dt > 0) {
    gesture.velocity = (e.clientX - gesture.lastX) / dt
  }
  gesture.lastX = e.clientX
  gesture.lastT = e.timeStamp

  paintCard(dx, 'none')
}

function finishSwipe(e: PointerEvent, cancelled = false) {
  if (!gesture.tracking || e.pointerId !== gesture.pointerId) return
  gesture.tracking = false

  try {
    if (cardRef.value?.hasPointerCapture?.(e.pointerId)) {
      cardRef.value.releasePointerCapture(e.pointerId)
    }
  } catch {
    // Ignore release failures.
  }

  if (!gesture.lockedHorizontal) {
    isSwiping.value = false
    return
  }

  gesture.lockedHorizontal = false
  gesture.suppressClickUntil = Date.now() + 250
  isSwiping.value = false

  const dx = e.clientX - gesture.startX
  const threshold = Math.min(SWIPE_MIN_PX, gesture.cardWidth * SWIPE_RATIO)
  const shouldDelete =
    !cancelled && (dx <= -threshold || (gesture.velocity <= -SWIPE_VELOCITY && dx <= -36))
  const shouldComplete =
    !cancelled && (dx >= threshold || (gesture.velocity >= SWIPE_VELOCITY && dx >= 36))

  if (shouldDelete) {
    isDismissing.value = true
    paintCard(-gesture.cardWidth, `transform 180ms ${SNAP_EASE}`)
    setTimeout(() => {
      emit('delete', props.task.id)
    }, 180)
  } else if (shouldComplete) {
    isDismissing.value = true
    paintCard(gesture.cardWidth, `transform 180ms ${SNAP_EASE}`)
    setTimeout(() => {
      emit('complete', props.task)
    }, 180)
  } else {
    paintCard(0, `transform 180ms ${SNAP_EASE}`)
  }
}

function handleTitleClick() {
  if (Date.now() < gesture.suppressClickUntil || isDismissing.value) return
  emit('click', props.task)
}

function handleDragStart(event: DragEvent) {
  if (cardRef.value && event.dataTransfer?.setDragImage) {
    event.dataTransfer.setDragImage(cardRef.value, 20, 20)
  }
  emit('dragstart', event, props.task.id)
}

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
  const classes: string[] = []
  if (props.variant === 'eliminate') {
    classes.push('opacity-70')
  }
  if (props.isActiveFocus) {
    classes.push('bg-primary/[0.06] border-l-2 border-primary rounded-r-lg pl-2')
  }
  return classes.join(' ')
})

const checkDotClass = computed(() => {
  switch (props.variant) {
    case 'do-first':
      return 'border-error/80 text-error hover:bg-error/15 hover:border-error active:bg-error/25'
    case 'delegate':
      return 'border-status-warn/80 text-status-warn hover:bg-status-warn/15 hover:border-status-warn active:bg-status-warn/25'
    case 'schedule':
      return 'border-primary/80 text-primary hover:bg-primary/15 hover:border-primary active:bg-primary/25'
    default:
      return 'border-outline/70 text-on-surface hover:bg-surface-container-high hover:border-on-surface/60 active:bg-surface-container-highest'
  }
})

const textVariantClass = computed(() => {
  if (props.variant === 'eliminate') {
    return 'line-through text-outline'
  }
  return 'font-medium text-on-surface'
})

const showDeleteBackdrop = computed(() => swipeOffsetX.value < -4)
const showCompleteBackdrop = computed(() => swipeOffsetX.value > 4)
</script>

<template>
  <div class="relative overflow-hidden">
    <!-- Swipe-Right Complete Reveal Layer -->
    <div
      v-show="showCompleteBackdrop"
      class="absolute inset-0 bg-secondary text-on-secondary rounded-lg flex items-center justify-start px-4 gap-1.5 select-none pointer-events-none"
      aria-hidden="true"
    >
      <Icon name="material-symbols:check-circle" class="text-[18px]" />
      <span class="text-xs font-semibold">Selesai</span>
    </div>

    <!-- Swipe-Left Delete Reveal Layer -->
    <div
      v-show="showDeleteBackdrop"
      class="absolute inset-0 bg-error text-on-error rounded-lg flex items-center justify-end px-4 gap-1.5 select-none pointer-events-none"
      aria-hidden="true"
    >
      <Icon name="material-symbols:delete-outline" class="text-[18px]" />
      <span class="text-xs font-semibold">Hapus</span>
    </div>

    <div
      ref="cardRef"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="finishSwipe($event, false)"
      @pointercancel="finishSwipe($event, true)"
      @contextmenu.prevent="emit('contextmenu', $event, task)"
      style="touch-action: pan-y;"
      class="task-card relative bg-background px-1 py-2 flex items-center justify-between gap-2 hover:bg-surface-container-low/60 transition-colors duration-150 group select-none"
      :class="[cardVariantClasses, { 'dragging': isDragging }]"
    >
      <div class="flex items-center gap-2.5 flex-1 min-w-0">
        <span
          data-drag-handle
          :draggable="!isTouchDevice ? 'true' : false"
          @dragstart="handleDragStart"
          @dragend="emit('dragend')"
          class="text-outline-variant/50 group-hover:text-outline cursor-grab active:cursor-grabbing shrink-0 hidden sm:flex items-center justify-center transition-colors"
          title="Seret untuk pindah kategori"
        >
          <Icon name="material-symbols:drag-indicator" class="text-[16px]" aria-hidden="true" />
        </span>
        <button
          data-task-action
          type="button"
          @click.stop="emit('complete', task)"
          class="group/check w-[18px] h-[18px] rounded-full border-[1.75px] transition-all duration-150 active:scale-90 shrink-0 flex items-center justify-center"
          :class="checkDotClass"
          :aria-label="`Selesaikan ${task.title}`"
          title="Selesaikan task"
        >
          <Icon
            name="material-symbols:check"
            class="text-[11px] opacity-0 scale-50 group-hover/check:opacity-100 group-hover/check:scale-100 group-active/check:opacity-100 group-active/check:scale-100 transition-all duration-150"
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          @click="handleTitleClick"
          class="text-left text-sm transition-colors duration-150 flex-1 min-w-0 flex items-center gap-1.5 cursor-pointer rounded-md min-h-9 py-0.5"
          :aria-label="`${task.title} — open details (${quadrantLabel})`"
        >
          <span
            v-if="isActiveFocus"
            class="w-1.5 h-1.5 rounded-full bg-primary quest-ready-pulse shrink-0"
            title="Sedang dimuat di Focus Timer"
            aria-hidden="true"
          />
          <span class="line-clamp-3 break-words min-w-0 flex-1 leading-snug" :class="textVariantClass">{{ task.title }}</span>
          <span
            v-if="isCopied"
            class="text-xs font-semibold text-primary bg-primary/10 px-1.5 py-0.5 rounded inline-flex items-center gap-1 shrink-0"
          >
            <Icon name="material-symbols:check-circle" class="text-[13px]" aria-hidden="true" /> Copied
          </span>
        </button>
      </div>

      <!-- Minimal Low-Noise Actions -->
      <div class="flex items-center gap-0.5 shrink-0" data-task-action>
        <!-- Promote to Do First (Delegate, Schedule, Inbox, Eliminate) -->
        <button
          v-if="variant !== 'do-first'"
          type="button"
          @click.stop="emit('move', task.id, 'do-first')"
          class="w-7 h-7 rounded-lg text-outline hover:text-error hover:bg-surface-container-high transition-colors flex items-center justify-center"
          title="Pindah ke Do First"
          aria-label="Pindah ke Do First"
        >
          <Icon name="material-symbols:arrow-upward" class="text-[15px]" aria-hidden="true" />
        </button>

        <!-- Focus Mode (Do First & Schedule) -->
        <button
          v-if="variant === 'do-first' || variant === 'schedule'"
          type="button"
          @click.stop="emit('focus', task)"
          class="w-7 h-7 rounded-lg transition-colors flex items-center justify-center"
          :class="isActiveFocus
            ? 'bg-primary text-on-primary shadow-2xs'
            : 'bg-surface-container-high text-on-surface hover:bg-on-surface hover:text-background'"
          :title="isActiveFocus ? 'Sedang aktif di Focus Timer' : 'Mulai Focus Mode'"
          aria-label="Mulai Focus Mode"
        >
          <Icon name="material-symbols:bolt" class="text-[15px]" aria-hidden="true" />
        </button>

        <!-- Move down to Delegate (Do First & Inbox) -->
        <button
          v-if="variant === 'do-first' || variant === 'inbox'"
          type="button"
          @click.stop="emit('move', task.id, 'delegate')"
          class="w-7 h-7 rounded-lg text-outline hover:text-status-warn hover:bg-surface-container-high transition-colors flex items-center justify-center"
          title="Pindah ke Delegate"
          aria-label="Pindah ke Delegate"
        >
          <Icon name="material-symbols:arrow-downward" class="text-[15px]" aria-hidden="true" />
        </button>

        <!-- Move to Schedule / Later (Delegate, Inbox, Eliminate) -->
        <button
          v-if="variant === 'delegate' || variant === 'inbox' || variant === 'eliminate'"
          type="button"
          @click.stop="emit('move', task.id, 'schedule')"
          class="w-7 h-7 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container-high transition-colors flex items-center justify-center"
          title="Geser ke Schedule (Later)"
          aria-label="Geser ke Schedule"
        >
          <Icon name="material-symbols:schedule" class="text-[15px]" aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>
