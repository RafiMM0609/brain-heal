<script setup lang="ts">
import { useFocusStore } from '~/stores/useFocusStore'
import { useTaskStore } from '~/stores/useTaskStore'
import { useStudyProgression } from '~/composables/useStudyProgression'
import { useMicroDelight } from '~/composables/useMicroDelight'
import { useToast } from '~/composables/useToast'
import AppModal from '~/components/ui/AppModal.vue'

const focusStore = useFocusStore()
const taskStore = useTaskStore()
const router = useRouter()
const { showToast } = useToast()
const {
  level,
  rankTitle,
  rankProgressPercent,
  xpToNextLevel,
  comboCount,
  comboMultiplier,
  awardRecallXp
} = useStudyProgression()
const {
  playCompleteSound,
  playComboSound,
  spawnParticleBurst
} = useMicroDelight()

const noteMode = ref<'recall' | 'offload'>('recall')
const offloadNote = ref('')
const isSubmitting = ref(false)

// Select Task modal inside closure flow
const showNextTaskSelector = ref(false)

const taskTitle = computed(() => focusStore.closureTaskData?.title || focusStore.activeTaskTitle || 'Focus Task')
const sessionMinutes = computed(() => focusStore.closureTaskData?.sessionMinutes ?? Math.max(1, Math.round(focusStore.durationSeconds / 60)))
const reward = computed(() => focusStore.lastSessionReward)

const displayMultiplier = computed(() => {
  if (reward.value && reward.value.multiplier > 1) return reward.value.multiplier
  if (comboCount.value >= 2 && comboMultiplier.value > 1) return comboMultiplier.value
  return 1
})

const displayComboCount = computed(() => {
  if (reward.value && reward.value.comboCount >= 2) return reward.value.comboCount
  return comboCount.value
})

const hasRecallInput = computed(() => noteMode.value === 'recall' && offloadNote.value.trim().length > 0)

function resetForm() {
  noteMode.value = 'recall'
  offloadNote.value = ''
  showNextTaskSelector.value = false
  isSubmitting.value = false
}

watch(() => focusStore.isMentalClosureOpen, (val) => {
  if (val) {
    resetForm()
    nextTick(() => {
      spawnParticleBurst()
      if (!reward.value?.leveledUp) {
        if (displayComboCount.value >= 2) {
          playComboSound(displayComboCount.value)
        } else {
          playCompleteSound()
        }
      }
    })
  }
})

function finalizeClosure(action: 'nextTask' | 'break' | 'matrix' | 'done') {
  if (isSubmitting.value) return
  isSubmitting.value = true

  const activeId = focusStore.closureTaskData?.id || focusStore.activeTaskId
  const note = offloadNote.value.trim()
  const titleSnapshot = taskTitle.value
  const currentMode = noteMode.value

  // 1. Optimistically update tasks & recall/offload note without blocking UI navigation
  if (activeId) {
    taskStore.toggleTaskComplete(activeId).catch(() => {})
  }
  if (note) {
    if (currentMode === 'recall') {
      taskStore.addTask(`[Recall · ${titleSnapshot}] ${note}`, 'inbox').catch(() => {})
      const recallResult = awardRecallXp()
      if (recallResult.gainedXp > 0) {
        showToast(`Active Recall tersimpan! +${recallResult.gainedXp} XP`, 'success')
      }
    } else {
      taskStore.addTask(`[From ${titleSnapshot}] ${note}`, 'inbox').catch(() => {})
    }
  }

  // 2. Clear active focus task in focus store
  focusStore.activeTaskId = null
  focusStore.activeTaskTitle = ''

  // 3. Close modal & navigate immediately
  focusStore.closeMentalClosure()
  isSubmitting.value = false

  if (action === 'break') {
    focusStore.setMode('shortBreak', 5)
    focusStore.startTimer()
    router.push('/execute')
  } else if (action === 'nextTask') {
    showNextTaskSelector.value = true
  } else if (action === 'matrix') {
    router.push('/')
  }
}

function selectNextTask(id: string, title: string) {
  focusStore.setFocusTask(id, title)
  showNextTaskSelector.value = false
  focusStore.setMode('work', 25)
  router.push('/execute')
}
</script>

<template>
  <div>
    <!-- Primary Study Victory & Active Recall Modal -->
    <AppModal
      :isOpen="focusStore.isMentalClosureOpen"
      @close="focusStore.closeMentalClosure()"
    >
      <template #header>
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-full bg-status-online-surface text-status-online border border-status-online/35 flex items-center justify-center shrink-0">
            <Icon name="material-symbols:check-circle" class="text-[18px]" aria-hidden="true" />
          </div>
          <div class="min-w-0">
            <span class="block text-xs font-extrabold uppercase tracking-wider text-primary leading-tight">
              Study Victory
            </span>
            <span class="block text-xs text-on-surface-variant truncate">
              {{ taskTitle }}
            </span>
          </div>
        </div>
      </template>

      <div class="space-y-4 text-on-surface">
        <!-- Compact Victory Receipt -->
        <div class="zeroman-edge rounded-2xl bg-surface-container-low border border-surface-variant p-3.5 space-y-2.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <span
                v-if="reward && reward.gainedXp > 0"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-status-online-surface border border-status-online/40 text-status-online font-mono text-sm font-extrabold tracking-tight"
              >
                <Icon name="material-symbols:bolt" class="text-[16px]" aria-hidden="true" />
                <span>+{{ reward.gainedXp }} XP</span>
              </span>
              <span
                v-else
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-primary/15 border border-primary/40 text-primary font-mono text-xs font-extrabold"
              >
                <Icon name="material-symbols:timer" class="text-[15px]" aria-hidden="true" />
                <span>{{ sessionMinutes }}m Sesi Selesai</span>
              </span>

              <!-- Combo Multiplier Badge -->
              <span
                v-if="displayMultiplier > 1"
                class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-tertiary/15 border border-tertiary/40 text-tertiary font-mono text-xs font-extrabold"
              >
                <span>Combo x{{ displayMultiplier }}</span>
              </span>

              <!-- Level Up Badge -->
              <span
                v-if="reward?.leveledUp"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-primary/20 border border-primary/50 text-primary text-[11px] font-extrabold uppercase tracking-wider"
              >
                Level Up!
              </span>
            </div>

            <div class="flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-variant">
              <span
                v-if="focusStore.studyIntent"
                class="px-2 py-0.5 rounded-md bg-primary/10 border border-primary/25 text-primary font-bold"
              >
                {{ focusStore.studyIntent }}
              </span>
              <span class="font-mono">{{ sessionMinutes }}m</span>
            </div>
          </div>

          <!-- Rank Progress Bar -->
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="font-bold text-on-surface truncate">
                {{ rankTitle }} · Lv.{{ level }}
              </span>
              <span class="font-mono text-[11px] text-on-surface-variant shrink-0">
                {{ xpToNextLevel > 0 ? `${xpToNextLevel} XP ke Lv.${level + 1}` : 'Max Rank' }}
              </span>
            </div>
            <div
              class="h-2 w-full rounded-full bg-surface-container-highest overflow-hidden"
              role="progressbar"
              :aria-valuenow="rankProgressPercent"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-label="`Progress rank ${rankTitle} level ${level}`"
            >
              <div
                class="h-full rounded-full bg-gradient-to-r from-primary to-status-online transition-all duration-500"
                :style="{ width: `${rankProgressPercent}%` }"
              />
            </div>
          </div>
        </div>

        <!-- Dual-Purpose Active Recall (Feynman) / Offload Input -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div
              class="inline-flex items-center p-0.5 rounded-xl bg-surface-container-low border border-surface-variant"
              role="tablist"
              aria-label="Mode catatan penutup"
            >
              <button
                type="button"
                role="tab"
                :aria-selected="noteMode === 'recall'"
                @click="noteMode = 'recall'"
                class="px-2.5 py-1 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
                :class="noteMode === 'recall'
                  ? 'bg-primary/20 text-primary'
                  : 'text-on-surface-variant hover:text-on-surface'"
              >
                <Icon name="material-symbols:psychology" class="text-[14px]" aria-hidden="true" />
                <span>Active Recall</span>
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="noteMode === 'offload'"
                @click="noteMode = 'offload'"
                class="px-2.5 py-1 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
                :class="noteMode === 'offload'
                  ? 'bg-surface-container-highest text-on-surface'
                  : 'text-on-surface-variant hover:text-on-surface'"
              >
                <Icon name="material-symbols:notes" class="text-[14px]" aria-hidden="true" />
                <span>Offload</span>
              </button>
            </div>

            <span
              v-if="noteMode === 'recall'"
              class="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full transition-colors"
              :class="hasRecallInput
                ? 'bg-status-online-surface text-status-online border border-status-online/40'
                : 'bg-primary/10 text-primary border border-primary/25'"
            >
              +15 XP
            </span>
          </div>

          <input
            id="closure-offload-note"
            v-model="offloadNote"
            type="text"
            enterkeyhint="done"
            :placeholder="noteMode === 'recall'
              ? 'Apa 1 hal penting yang baru lu pahami? (+15 XP Active Recall)'
              : 'Any leftover thoughts or next steps? (optional)'"
            aria-describedby="closure-offload-hint"
            class="w-full min-h-12 px-3.5 py-3 bg-surface-container-low border border-surface-variant rounded-xl text-base text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary transition-colors"
          />
          <p id="closure-offload-hint" class="text-xs text-on-surface-variant">
            <template v-if="noteMode === 'recall'">
              Feynman Recall: tulis 1 inti materi biar nempel di otak — disimpan ke Inbox + bonus +15 XP.
            </template>
            <template v-else>
              Anything you write here lands in your Raw Inbox, so you can stop holding it in your head.
            </template>
          </p>
        </div>

        <!-- 2 Primary Action Buttons -->
        <div class="space-y-2 pt-1">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              @click="finalizeClosure('nextTask')"
              :disabled="isSubmitting"
              class="w-full min-h-12 py-2.5 px-4 bg-primary text-on-primary font-bold rounded-xl shadow-xs hover:bg-primary-container transition-all flex items-center justify-center gap-2 text-sm sm:text-base active:scale-95 cursor-pointer"
            >
              <Icon name="material-symbols:bolt" class="text-[18px]" aria-hidden="true" />
              <span>Pick next task</span>
            </button>

            <button
              type="button"
              @click="finalizeClosure('break')"
              :disabled="isSubmitting"
              class="w-full min-h-12 py-2.5 px-4 bg-secondary text-on-secondary font-bold rounded-xl shadow-xs hover:opacity-90 transition-all flex items-center justify-center gap-2 text-sm sm:text-base active:scale-95 cursor-pointer"
            >
              <Icon name="material-symbols:local-cafe" class="text-[18px]" aria-hidden="true" />
              <span>Take a 5 min break</span>
            </button>
          </div>

          <div class="flex items-center justify-center gap-4 pt-1">
            <button
              type="button"
              @click="finalizeClosure('matrix')"
              :disabled="isSubmitting"
              class="text-sm font-semibold text-on-surface-variant hover:text-primary transition-colors py-1 px-2.5 rounded-lg hover:bg-surface-container-low cursor-pointer flex items-center gap-1"
            >
              <Icon name="material-symbols:grid-view" class="text-[14px]" aria-hidden="true" />
              <span>Back to Priority Engine</span>
            </button>

            <span class="text-outline-variant" aria-hidden="true">•</span>

            <button
              type="button"
              @click="finalizeClosure('done')"
              :disabled="isSubmitting"
              class="text-sm font-semibold text-on-surface-variant hover:text-on-surface transition-colors py-2 px-2.5 min-h-9 rounded-lg hover:bg-surface-container-low cursor-pointer flex items-center gap-1"
            >
              <Icon name="material-symbols:check" class="text-[14px]" aria-hidden="true" />
              <span>Just finish</span>
            </button>
          </div>
        </div>
      </div>
    </AppModal>

    <!-- Secondary Modal: Select Next Task -->
    <AppModal
      :isOpen="showNextTaskSelector"
      title="Pick the next task"
      @close="showNextTaskSelector = false"
    >
      <div class="space-y-3">
        <p class="text-xs text-on-surface-variant mb-3">
          Choose one task to keep the focus block going.
        </p>

        <div v-if="taskStore.tasks.filter(t => !t.completed).length === 0" class="text-center py-6 text-on-surface-variant text-sm">
          No open tasks left. Head back to the Priority Engine to capture the next one.
        </div>

        <div
          v-for="task in taskStore.tasks.filter(t => !t.completed)"
          :key="task.id"
          class="p-3.5 bg-surface-container-low rounded-xl border border-surface-variant hover:border-primary/50 flex items-center justify-between gap-2 group transition-all"
        >
          <button
            type="button"
            @click="selectNextTask(task.id, task.title)"
            class="flex items-center gap-3 min-w-0 flex-1 text-left rounded-lg min-h-11"
            :aria-label="`Start focus on ${task.title}`"
          >
            <Icon name="material-symbols:play-circle-outline" class="text-primary text-[22px] group-hover:scale-110 transition-transform shrink-0" aria-hidden="true" />
            <div>
              <h4 class="font-bold text-on-surface text-sm">{{ task.title }}</h4>
              <span class="text-[10px] text-on-surface-variant uppercase font-medium">{{ task.quadrant }}</span>
            </div>
          </button>
          <span class="text-xs font-bold text-primary px-2.5 py-1 bg-primary/10 rounded-lg group-hover:bg-primary group-hover:text-on-primary transition-colors shrink-0" aria-hidden="true">
            Start
          </span>
        </div>
      </div>
    </AppModal>
  </div>
</template>
