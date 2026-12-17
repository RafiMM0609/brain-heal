import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive, ref, nextTick } from 'vue'
import MiniFocusCompanion from '~/components/features/focus/MiniFocusCompanion.vue'
import type { FocusMode } from '~/types/focus'

const mockFocusStore = reactive<{
  mode: FocusMode
  isRunning: boolean
}>({
  mode: 'work',
  isRunning: false
})

const mockLevel = ref(1)
const mockRankTitle = ref('Spark Seeker')
const mockComboCount = ref(0)
const mockRecordPet = vi.fn()
const mockPlayPetPurrSound = vi.fn()
const mockSpawnParticleBurst = vi.fn()

vi.mock('~/stores/useFocusStore', () => ({
  useFocusStore: () => mockFocusStore
}))

vi.mock('~/composables/useStudyProgression', () => ({
  useStudyProgression: () => ({
    level: mockLevel,
    rankTitle: mockRankTitle,
    comboCount: mockComboCount,
    recordPet: mockRecordPet
  })
}))

vi.mock('~/composables/useMicroDelight', () => ({
  useMicroDelight: () => ({
    playPetPurrSound: mockPlayPetPurrSound,
    spawnParticleBurst: mockSpawnParticleBurst
  })
}))

describe('components/features/focus/MiniFocusCompanion.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mockFocusStore.mode = 'work'
    mockFocusStore.isRunning = false
    mockLevel.value = 1
    mockRankTitle.value = 'Spark Seeker'
    mockComboCount.value = 0
    mockRecordPet.mockClear()
    mockPlayPetPurrSound.mockClear()
    mockSpawnParticleBurst.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders idle, focusing, break, and combo moods accurately', async () => {
    const wrapper = mount(MiniFocusCompanion)
    const button = wrapper.find('button')

    // Idle
    expect(button.attributes('data-mood')).toBe('idle')
    expect(wrapper.find('[data-eyes="idle"]').exists()).toBe(true)
    expect(wrapper.find('[data-sleep-zzz="true"]').exists()).toBe(false)

    // Focusing
    mockFocusStore.isRunning = true
    await nextTick()
    expect(button.attributes('data-mood')).toBe('focusing')
    expect(wrapper.find('[data-eyes="focusing"]').exists()).toBe(true)

    // Combo (comboCount >= 2 while not on break)
    mockComboCount.value = 3
    await nextTick()
    expect(button.attributes('data-mood')).toBe('combo')
    expect(wrapper.find('[data-eyes="combo"]').exists()).toBe(true)
    expect(wrapper.find('[data-combo-aura="true"]').exists()).toBe(true)

    // Break overrides combo with peaceful sleeping eyes + zzz
    mockFocusStore.mode = 'shortBreak'
    await nextTick()
    expect(button.attributes('data-mood')).toBe('break')
    expect(wrapper.find('[data-eyes="break"]').exists()).toBe(true)
    expect(wrapper.find('[data-sleep-zzz="true"]').exists()).toBe(true)
    expect(wrapper.find('[data-combo-aura="true"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('evolves cat accessories across study levels (Lv 1-2, Lv 3-4 glasses, Lv 5-6 headphones, Lv 7+ crown)', async () => {
    const wrapper = mount(MiniFocusCompanion)

    // Lv 1-2: classic kitten, no accessories
    expect(wrapper.find('[data-accessory]').exists()).toBe(false)

    mockLevel.value = 2
    await nextTick()
    expect(wrapper.find('[data-accessory]').exists()).toBe(false)

    // Lv 3-4: scholar glasses
    mockLevel.value = 3
    mockRankTitle.value = 'Deep Diver'
    await nextTick()
    expect(wrapper.find('[data-accessory="glasses"]').exists()).toBe(true)
    expect(wrapper.find('[data-accessory="headphones"]').exists()).toBe(false)
    expect(wrapper.find('[data-accessory="crown"]').exists()).toBe(false)

    // Lv 5-6: copper headphones
    mockLevel.value = 5
    mockRankTitle.value = 'Synapse Crafter'
    await nextTick()
    expect(wrapper.find('[data-accessory="headphones"]').exists()).toBe(true)
    expect(wrapper.find('[data-accessory="glasses"]').exists()).toBe(false)

    // Lv 7+: bioluminescent aurora crown
    mockLevel.value = 7
    mockRankTitle.value = 'Cognitive Sage'
    await nextTick()
    expect(wrapper.find('[data-accessory="crown"]').exists()).toBe(true)
    expect(wrapper.find('[data-accessory="headphones"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('supports sm (default) and md sizes for InlineFocusCard and FocusDashboard', () => {
    const smWrapper = mount(MiniFocusCompanion)
    expect(smWrapper.find('button').classes()).toContain('w-9')
    expect(smWrapper.find('button').classes()).toContain('h-8')
    smWrapper.unmount()

    const mdWrapper = mount(MiniFocusCompanion, {
      props: { size: 'md' }
    })
    expect(mdWrapper.find('button').classes()).toContain('w-14')
    expect(mdWrapper.find('button').classes()).toContain('h-12')
    mdWrapper.unmount()
  })

  it('handles petting click: triggers purr sound, recordPet, particle burst, happy eyes, and rotating whisper bubble', async () => {
    mockLevel.value = 4
    mockRankTitle.value = 'Flow Architect'
    const wrapper = mount(MiniFocusCompanion)
    const button = wrapper.find('button')

    await button.trigger('click', { clientX: 120, clientY: 90 })

    expect(mockRecordPet).toHaveBeenCalledTimes(1)
    expect(mockPlayPetPurrSound).toHaveBeenCalledTimes(1)
    expect(mockSpawnParticleBurst).toHaveBeenCalledWith({ x: 120, y: 84 })

    // Petting expression + rising heart
    expect(button.attributes('data-mood')).toBe('petting')
    expect(wrapper.find('[data-eyes="petting"]').exists()).toBe(true)
    expect(wrapper.find('[data-pet-heart="true"]').exists()).toBe(true)

    // First petting whisper bubble
    const bubble1 = wrapper.find('[data-whisper-bubble="true"]')
    expect(bubble1.exists()).toBe(true)
    expect(bubble1.classes()).toContain('pointer-events-none')
    expect(bubble1.text()).toContain('Meow! Semangat belajar')

    // Petting mood ends after 1.1s while whisper stays until 2.6s
    vi.advanceTimersByTime(1100)
    await nextTick()
    expect(button.attributes('data-mood')).toBe('idle')
    expect(wrapper.find('[data-whisper-bubble="true"]').exists()).toBe(true)

    // Second pet rotates whisper to Lv.{level} {rankTitle}
    await button.trigger('click', { clientX: 50, clientY: 50 })
    expect(wrapper.find('[data-whisper-bubble="true"]').text()).toContain('Lv.4 Flow Architect')

    // Whisper auto-hides after 2.6s
    vi.advanceTimersByTime(2600)
    await nextTick()
    expect(wrapper.find('[data-whisper-bubble="true"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('shows contextual whisper bubbles on focus/break transitions and respects showBubble=false', async () => {
    const wrapper = mount(MiniFocusCompanion)

    // Transition to focusing
    mockFocusStore.isRunning = true
    await nextTick()
    expect(wrapper.find('[data-whisper-bubble="true"]').text()).toContain('Gas fokus!')

    // Transition to break
    mockFocusStore.mode = 'shortBreak'
    await nextTick()
    expect(wrapper.find('[data-whisper-bubble="true"]').text()).toContain('Minum air dulu~')

    wrapper.unmount()

    // With showBubble=false, bubble stays hidden even on click
    const quietWrapper = mount(MiniFocusCompanion, {
      props: { showBubble: false }
    })
    await quietWrapper.find('button').trigger('click', { clientX: 10, clientY: 10 })
    expect(quietWrapper.find('[data-whisper-bubble="true"]').exists()).toBe(false)
    expect(mockRecordPet).toHaveBeenCalled()
    quietWrapper.unmount()
  })
})
