import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import TaskItemCard from '~/components/features/prep/TaskItemCard.vue'
import type { TaskItem } from '~/types/task'

const sampleTask: TaskItem = {
  id: 'task-123',
  title: 'Improve UI ACP Factory',
  quadrant: 'do-first',
  createdAt: '2026-12-01T00:00:00.000Z',
  completed: false
}

const globalStubs = {
  Icon: {
    template: '<span class="icon-stub" :data-name="name" />',
    props: ['name']
  }
}

describe('components/features/prep/TaskItemCard.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders Focus, Move-to-Delegate (down arrow), and Complete buttons without a delete button for do-first tasks', async () => {
    const wrapper = mount(TaskItemCard, {
      props: { task: sampleTask, variant: 'do-first' },
      global: { stubs: globalStubs }
    })

    expect(wrapper.find('button[aria-label="Pindah ke Do First"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Geser ke Schedule"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Hapus task"]').exists()).toBe(false)

    await wrapper.find('button[aria-label="Mulai Focus Mode"]').trigger('click')
    expect(wrapper.emitted('focus')?.[0]).toEqual([sampleTask])

    await wrapper.find('button[aria-label="Pindah ke Delegate"]').trigger('click')
    expect(wrapper.emitted('move')?.[0]).toEqual(['task-123', 'delegate'])

    await wrapper.find(`button[aria-label="Selesaikan ${sampleTask.title}"]`).trigger('click')
    expect(wrapper.emitted('complete')?.[0]).toEqual([sampleTask])
  })

  it('shows up-arrow (Do First) and clock (Schedule) buttons for delegate tasks', async () => {
    const delegateWrapper = mount(TaskItemCard, {
      props: { task: { ...sampleTask, quadrant: 'delegate' }, variant: 'delegate' },
      global: { stubs: globalStubs }
    })

    expect(delegateWrapper.find('button[aria-label="Mulai Focus Mode"]').exists()).toBe(false)
    expect(delegateWrapper.find('button[aria-label="Pindah ke Delegate"]').exists()).toBe(false)

    await delegateWrapper.find('button[aria-label="Pindah ke Do First"]').trigger('click')
    expect(delegateWrapper.emitted('move')?.[0]).toEqual(['task-123', 'do-first'])

    await delegateWrapper.find('button[aria-label="Geser ke Schedule"]').trigger('click')
    expect(delegateWrapper.emitted('move')?.[1]).toEqual(['task-123', 'schedule'])
  })

  it('shows up-arrow and Focus buttons for schedule tasks', async () => {
    const scheduleWrapper = mount(TaskItemCard, {
      props: { task: { ...sampleTask, quadrant: 'schedule' }, variant: 'schedule' },
      global: { stubs: globalStubs }
    })

    expect(scheduleWrapper.find('button[aria-label="Geser ke Schedule"]').exists()).toBe(false)
    expect(scheduleWrapper.find('button[aria-label="Mulai Focus Mode"]').exists()).toBe(true)

    await scheduleWrapper.find('button[aria-label="Pindah ke Do First"]').trigger('click')
    expect(scheduleWrapper.emitted('move')?.[0]).toEqual(['task-123', 'do-first'])
  })

  it('emits delete when slid left past the threshold and ignores short slides', async () => {
    const wrapper = mount(TaskItemCard, {
      props: { task: sampleTask, variant: 'do-first' },
      global: { stubs: globalStubs }
    })

    const card = wrapper.find('.task-card')

    // Short slide (only -25px): should snap back without deleting
    await card.trigger('pointerdown', { pointerId: 1, button: 0, pointerType: 'touch', clientX: 200, clientY: 20 })
    await card.trigger('pointermove', { pointerId: 1, clientX: 175, clientY: 20 })
    await card.trigger('pointerup', { pointerId: 1, clientX: 175, clientY: 20 })
    vi.advanceTimersByTime(250)
    expect(wrapper.emitted('delete')).toBeUndefined()

    // Full slide left (-120px): should emit delete after exit animation
    await card.trigger('pointerdown', { pointerId: 2, button: 0, pointerType: 'touch', clientX: 200, clientY: 20 })
    await card.trigger('pointermove', { pointerId: 2, clientX: 80, clientY: 20 })
    await card.trigger('pointerup', { pointerId: 2, clientX: 80, clientY: 20 })
    vi.advanceTimersByTime(200)
    expect(wrapper.emitted('delete')?.[0]).toEqual(['task-123'])
  })
})
