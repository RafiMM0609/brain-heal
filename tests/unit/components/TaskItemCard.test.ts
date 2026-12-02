import { describe, it, expect } from 'vitest'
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
  it('renders Focus, Schedule, Delete, and Complete icon buttons for do-first tasks', async () => {
    const wrapper = mount(TaskItemCard, {
      props: { task: sampleTask, variant: 'do-first' },
      global: { stubs: globalStubs }
    })

    expect(wrapper.find('button[aria-label="Pindah ke Do First"]').exists()).toBe(false)

    await wrapper.find('button[aria-label="Mulai Focus Mode"]').trigger('click')
    expect(wrapper.emitted('focus')?.[0]).toEqual([sampleTask])

    await wrapper.find('button[aria-label="Geser ke Schedule"]').trigger('click')
    expect(wrapper.emitted('move')?.[0]).toEqual(['task-123', 'schedule'])

    await wrapper.find(`button[aria-label="Selesaikan ${sampleTask.title}"]`).trigger('click')
    expect(wrapper.emitted('complete')?.[0]).toEqual([sampleTask])

    await wrapper.find('button[aria-label="Hapus task"]').trigger('click')
    expect(wrapper.emitted('delete')?.[0]).toEqual(['task-123'])
  })

  it('shows promote-to-do-first button for delegate and schedule tasks', async () => {
    const delegateWrapper = mount(TaskItemCard, {
      props: { task: { ...sampleTask, quadrant: 'delegate' }, variant: 'delegate' },
      global: { stubs: globalStubs }
    })

    expect(delegateWrapper.find('button[aria-label="Mulai Focus Mode"]').exists()).toBe(false)
    await delegateWrapper.find('button[aria-label="Pindah ke Do First"]').trigger('click')
    expect(delegateWrapper.emitted('move')?.[0]).toEqual(['task-123', 'do-first'])

    const scheduleWrapper = mount(TaskItemCard, {
      props: { task: { ...sampleTask, quadrant: 'schedule' }, variant: 'schedule' },
      global: { stubs: globalStubs }
    })

    expect(scheduleWrapper.find('button[aria-label="Geser ke Schedule"]').exists()).toBe(false)
    expect(scheduleWrapper.find('button[aria-label="Mulai Focus Mode"]').exists()).toBe(true)
    await scheduleWrapper.find('button[aria-label="Pindah ke Do First"]').trigger('click')
    expect(scheduleWrapper.emitted('move')?.[0]).toEqual(['task-123', 'do-first'])
  })
})
