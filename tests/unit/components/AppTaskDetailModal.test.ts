import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import AppTaskDetailModal from '~/components/ui/AppTaskDetailModal.vue'
import type { TaskItem } from '~/types/task'

const mockDeleteTaskWithUndo = vi.fn()
const mockCloseTaskDetail = vi.fn()
const mockSetFocusTask = vi.fn()
const mockPush = vi.fn()
const mockShowToast = vi.fn()

const selectedTask = ref<TaskItem | null>({
  id: 'task-99',
  title: 'build be buat voice integrate ke hackaton apps',
  quadrant: 'do-first',
  createdAt: '2026-12-02T00:00:00.000Z',
  completed: false
})

vi.stubGlobal('useRouter', () => ({ push: mockPush }))

vi.mock('~/stores/useFocusStore', () => ({
  useFocusStore: () => ({ setFocusTask: mockSetFocusTask })
}))

vi.mock('~/composables/useTaskDetailModal', () => ({
  useTaskDetailModal: () => ({
    isModalOpen: ref(true),
    selectedTask,
    closeTaskDetail: mockCloseTaskDetail
  })
}))

vi.mock('~/composables/useTaskActions', () => ({
  useTaskActions: () => ({ deleteTaskWithUndo: mockDeleteTaskWithUndo })
}))

vi.mock('~/composables/useToast', () => ({
  useToast: () => ({ showToast: mockShowToast })
}))

describe('components/ui/AppTaskDetailModal.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('visualViewport', {
      height: 800,
      offsetTop: 0,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.stubGlobal('useRouter', () => ({ push: mockPush }))
  })

  it('renders a single "Task" header heading alongside the Delete button', async () => {
    const wrapper = mount(AppTaskDetailModal, {
      global: {
        stubs: {
          ClientOnly: { template: '<div><slot /></div>' },
          Teleport: { template: '<div><slot /></div>' },
          Transition: { template: '<div><slot /></div>' },
          Icon: { template: '<span class="icon-stub" />', props: ['name'] }
        }
      }
    })

    const titles = wrapper.findAll('#modal-title')
    expect(titles).toHaveLength(1)
    expect(titles[0].text()).toBe('Task')

    const deleteBtn = wrapper.findAll('button').find(b => b.text().includes('Delete'))
    expect(deleteBtn).toBeDefined()
    await deleteBtn!.trigger('click')

    expect(mockCloseTaskDetail).toHaveBeenCalledTimes(1)
    expect(mockDeleteTaskWithUndo).toHaveBeenCalledWith('task-99')
  })
})
