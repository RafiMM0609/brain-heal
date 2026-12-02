import { ref, computed, watch, onMounted, onUnmounted, getCurrentInstance } from 'vue'
import { useFocusStore } from '~/stores/useFocusStore'
import type { CompanionMood, CatTheme, CompanionSettings, CompanionStats, CatAccessory, AccessoryDefinition } from '~/types/companion'

export const ACCESSORY_CATALOG: AccessoryDefinition[] = [
  { id: 'none', name: 'Polos (Natural)', icon: '🐾', requiredFish: 0, description: 'Tampilan alami tanpa hiasan' },
  { id: 'glasses', name: 'Study Glasses', icon: '👓', requiredFish: 2, description: 'Kacamata pintar untuk sesi belajar' },
  { id: 'chef-hat', name: 'Chef Hat', icon: '👨‍🍳', requiredFish: 5, description: 'Koki handal penyaji camilan lezat' },
  { id: 'crown', name: 'Royal Crown', icon: '👑', requiredFish: 9, description: 'Mahkota emas master fokus' },
  { id: 'sleep-cap', name: 'Nightcap', icon: '💤', requiredFish: 14, description: 'Topi tidur santai untuk recovery' },
  { id: 'scarf', name: 'Cozy Scarf', icon: '🧣', requiredFish: 20, description: 'Syal rajut hangat penjaga kenyamanan' }
]

const DEFAULT_SETTINGS: CompanionSettings = {
  enabled: true,
  soundEnabled: true,
  name: 'Mochi',
  isMinimized: false,
  isRoaming: true,
  theme: 'orange',
  position: null,
  accessory: 'none',
  unlockedAccessories: ['none']
}

const DEFAULT_STATS: CompanionStats = {
  pets: 0,
  keystrokes: 0,
  fishTreats: 2, // 2 initial welcome treats to let user try immediately
  fishFed: 0,
  friendshipLevel: 1
}

// Global shared state across components
const settings = ref<CompanionSettings>({ ...DEFAULT_SETTINGS })
const stats = ref<CompanionStats>({ ...DEFAULT_STATS })
const isPetted = ref<boolean>(false)
const isEating = ref<boolean>(false)
const isTyping = ref<boolean>(false)
const isHeld = ref<boolean>(false)
const isWalking = ref<boolean>(false)
const walkingDirection = ref<'left' | 'right'>('right')
const lastKeyTimestamp = ref<number>(0)
const speechMessage = ref<string>('Meow! Ready to focus together? 🐾')
const hearts = ref<Array<{ id: number; x: number; y: number }>>([])
const floatingRewards = ref<Array<{ id: number; x: number; y: number; icon: string; text: string }>>([])

let heartIdCounter = 0
let audioCtx: AudioContext | null = null
let typingTimeout: ReturnType<typeof setTimeout> | null = null
let pettedTimeout: ReturnType<typeof setTimeout> | null = null
let eatingTimeout: ReturnType<typeof setTimeout> | null = null
let messageCycleTimeout: ReturnType<typeof setInterval> | null = null
let storageHydrated = false
let globalListenersAttached = false
let mountedConsumers = 0

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (AudioCtx) {
      audioCtx = new AudioCtx()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

// Synthesizes a soft, endearing cat meow via Web Audio API
function playMeowSound() {
  if (!settings.value.soundEnabled) return
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(460, now)
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.12)
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.35)

    gain.gain.setValueAtTime(0.001, now)
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.08)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start(now)
    osc.stop(now + 0.42)
  } catch (err) {
    console.debug('[CatCompanion] Audio meow failed:', err)
  }
}

// Synthesizes a gentle purr vibration
function playPurrSound() {
  if (!settings.value.soundEnabled) return
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    const mainGain = ctx.createGain()

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(75, now)

    lfo.type = 'sine'
    lfo.frequency.setValueAtTime(24, now)

    lfoGain.gain.setValueAtTime(0.04, now)
    mainGain.gain.setValueAtTime(0.05, now)
    mainGain.gain.linearRampToValueAtTime(0.001, now + 0.8)

    lfo.connect(lfoGain.gain)
    osc.connect(mainGain)
    mainGain.connect(ctx.destination)

    osc.start(now)
    lfo.start(now)
    osc.stop(now + 0.8)
    lfo.stop(now + 0.8)
  } catch (err) {
    console.debug('[CatCompanion] Audio purr failed:', err)
  }
}

// Synthesizes a tiny soft paw tap
function playPawTapSound() {
  if (!settings.value.soundEnabled) return
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sine'
    const randomFreq = 320 + Math.random() * 80
    osc.frequency.setValueAtTime(randomFreq, now)
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.04)

    gain.gain.setValueAtTime(0.02, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start(now)
    osc.stop(now + 0.05)
  } catch (err) {
    console.debug('[CatCompanion] Audio tap failed:', err)
  }
}

// Synthesizes a cute little munch / crunch sound when feeding Mochi
function playEatingSound() {
  if (!settings.value.soundEnabled) return
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    // 3 small rhythmic bites
    ;[0, 0.12, 0.24].forEach((offset, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      const freq = 420 + idx * 50
      osc.frequency.setValueAtTime(freq, now + offset)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.4, now + offset + 0.04)

      gain.gain.setValueAtTime(0.04, now + offset)
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + offset)
      osc.stop(now + offset + 0.07)
    })

    setTimeout(() => {
      playPurrSound()
    }, 320)
  } catch (err) {
    console.debug('[CatCompanion] Audio eating failed:', err)
  }
}

function calculateFriendshipLevel(fedCount: number): number {
  if (fedCount >= 20) return 6
  if (fedCount >= 14) return 5
  if (fedCount >= 9) return 4
  if (fedCount >= 5) return 3
  if (fedCount >= 2) return 2
  return 1
}

export function useCatCompanion() {
  const focusStore = useFocusStore()

  // Load persisted settings once on client (not on every task completion / call)
  if (import.meta.client && !storageHydrated) {
    storageHydrated = true
    try {
      const savedSettings = localStorage.getItem('neuralflow_cat_companion_settings')
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings)
        settings.value = {
          ...DEFAULT_SETTINGS,
          ...parsed,
          accessory: parsed.accessory || 'none',
          unlockedAccessories: Array.isArray(parsed.unlockedAccessories) ? parsed.unlockedAccessories : ['none']
        }
      }
      const savedStats = localStorage.getItem('neuralflow_cat_companion_stats')
      if (savedStats) {
        const parsed = JSON.parse(savedStats)
        stats.value = {
          ...DEFAULT_STATS,
          ...parsed,
          fishTreats: typeof parsed.fishTreats === 'number' ? parsed.fishTreats : DEFAULT_STATS.fishTreats,
          fishFed: typeof parsed.fishFed === 'number' ? parsed.fishFed : 0,
          friendshipLevel: typeof parsed.friendshipLevel === 'number' ? parsed.friendshipLevel : 1
        }
      }
    } catch (e) {
      console.warn('Failed to parse cat companion storage:', e)
    }
  }

  function saveSettings() {
    if (import.meta.client) {
      localStorage.setItem('neuralflow_cat_companion_settings', JSON.stringify(settings.value))
    }
  }

  function saveStats() {
    if (import.meta.client) {
      localStorage.setItem('neuralflow_cat_companion_stats', JSON.stringify(stats.value))
    }
  }

  function checkUnlockAccessories(): string | null {
    let newlyUnlocked: string | null = null
    ACCESSORY_CATALOG.forEach((item) => {
      if (stats.value.fishFed >= item.requiredFish && !settings.value.unlockedAccessories.includes(item.id)) {
        settings.value.unlockedAccessories.push(item.id)
        newlyUnlocked = item.name
      }
    })
    return newlyUnlocked
  }

  // Reactive Mood determination
  const mood = computed<CompanionMood>(() => {
    if (isEating.value) return 'eating'
    if (isHeld.value) return 'held'
    if (isPetted.value) return 'petted'

    // If timer is on break
    if (focusStore.isRunning && (focusStore.mode === 'shortBreak' || focusStore.mode === 'longBreak')) {
      return 'break'
    }

    // If user is actively typing right now
    if (isTyping.value) {
      return 'typing'
    }

    // If timer is running deep work
    if (focusStore.isRunning && (focusStore.mode === 'work' || focusStore.mode === 'quickWork')) {
      return 'focus'
    }

    // If walking around
    if (isWalking.value) {
      return 'walking'
    }

    return 'idle'
  })

  // Dialogue lines per mood
  const moodMessages: Record<CompanionMood, string[]> = {
    idle: [
      'Ready when you are! Klik untuk elus atau beri makan 🐾',
      'Hydrate and relax your shoulders! 💧',
      'Small steps every day lead to big results ✨',
      'Watching over your brain healing process 🌸'
    ],
    typing: [
      'Bongo paws engaged! Tap tap tap! ⌨️',
      'Look at that writing speed! Amazing! 🚀',
      'Capture all those thoughts into reality 📝',
      'Fast typing detected! Keep that rhythm! 🔥'
    ],
    focus: [
      'Deep work mode! Locked in together! 🎯',
      'Study glasses on. No distractions allowed 👓',
      'Flow state achieved... Keep going strong! ⚡',
      'Healing our focus one minute at a time 🌿'
    ],
    break: [
      'Rest time! Time for a warm beverage ☕',
      'Zzz... Dopamine receptors recharging 💤',
      'Stretch those paws and take a deep breath 🧘',
      'Good work on that session! Rest well 🌸'
    ],
    celebrate: [
      'Paws in the air! You did it! 🎉',
      'Session completed! High five! 🐾',
      'Look at that focus achievement! So proud! 🌟'
    ],
    petted: [
      'Purrrrrr... thank you for the love! 💖',
      'Nyaa~ Dopamine boost unlocked! ✨',
      'Meow! You are doing your best, keep it up! 🌸',
      '*Happy purrs and soft ear twitches* 🐾'
    ],
    eating: [
      'Nom nom nom! Ikan favoritku! Enak banget! 🐟💖',
      'Nyam nyam nyam! Makasih yaa camilannya! 🐾✨',
      'Purrrrr... energi Mochi bertambah 100%! ⚡😻',
      '*crunch crunch* Rasa salmon paling juara! 🍣🌟'
    ],
    walking: [
      'Strolling around to stretch my tiny paws! 🐾',
      'Sniffing out some good productivity vibes... 🌸',
      'Just taking a quick lap! Tell me when we focus! 🏃‍♂️',
      'Exploring your screen! Looking nice today ✨'
    ],
    held: [
      'Wheee! Flying cat! Where are we going? 🚀',
      'Picked up by the scruff! Mew! 😻',
      'Hold on tight! Air travel mode activated! ✈️',
      'Putting me in a better spot? Thank you! 🐾'
    ]
  }

  function updateSpeechMessage(custom?: string) {
    if (custom) {
      speechMessage.value = custom
      return
    }
    const pool = moodMessages[mood.value] || moodMessages.idle
    const random = pool[Math.floor(Math.random() * pool.length)]
    speechMessage.value = random
  }

  // Pet action
  function petCat() {
    isPetted.value = true
    stats.value.pets += 1
    saveStats()

    if (Math.random() > 0.4) {
      playPurrSound()
    } else {
      playMeowSound()
    }

    const heart = {
      id: ++heartIdCounter,
      x: Math.floor(Math.random() * 40) - 20,
      y: -10
    }
    hearts.value.push(heart)
    setTimeout(() => {
      hearts.value = hearts.value.filter(h => h.id !== heart.id)
    }, 1500)

    updateSpeechMessage()

    if (pettedTimeout) clearTimeout(pettedTimeout)
    pettedTimeout = setTimeout(() => {
      isPetted.value = false
      updateSpeechMessage()
    }, 2400)
  }

  // Feed Mochi with fish treats
  function feedCat(): boolean {
    if (stats.value.fishTreats <= 0) {
      updateSpeechMessage('Belum ada ikan! Selesaikan sesi fokus atau task untuk dapat ikan 🐟✨')
      return false
    }

    stats.value.fishTreats -= 1
    stats.value.fishFed += 1
    stats.value.friendshipLevel = calculateFriendshipLevel(stats.value.fishFed)

    const newlyUnlocked = checkUnlockAccessories()
    saveStats()
    saveSettings()

    playEatingSound()

    isEating.value = true
    if (eatingTimeout) clearTimeout(eatingTimeout)
    eatingTimeout = setTimeout(() => {
      isEating.value = false
      updateSpeechMessage()
    }, 2600)

    const rewardId = ++heartIdCounter
    floatingRewards.value.push({
      id: rewardId,
      x: Math.floor(Math.random() * 30) - 15,
      y: -25,
      icon: '🐟',
      text: '+1 Nom Nom!'
    })
    setTimeout(() => {
      floatingRewards.value = floatingRewards.value.filter(r => r.id !== rewardId)
    }, 1800)

    if (newlyUnlocked) {
      updateSpeechMessage(`Level Up! Aksesoris baru terbuka: ${newlyUnlocked}! 🎉✨`)
    } else {
      updateSpeechMessage()
    }

    return true
  }

  // Add fish treats (e.g. from task completion, Pomodoro finish, typing milestone)
  function addFishTreats(count = 1, reason?: string) {
    stats.value.fishTreats += count
    saveStats()

    const treatId = ++heartIdCounter
    floatingRewards.value.push({
      id: treatId,
      x: Math.floor(Math.random() * 30) - 15,
      y: -30,
      icon: '🐟',
      text: `+${count} Fish!`
    })
    setTimeout(() => {
      floatingRewards.value = floatingRewards.value.filter(r => r.id !== treatId)
    }, 2200)

    if (reason) {
      updateSpeechMessage(`+${count} Ikan! (${reason}) 🐟🐾`)
    }
  }

  // Set accessory
  function setAccessory(acc: CatAccessory) {
    if (settings.value.unlockedAccessories.includes(acc) || acc === 'none') {
      settings.value.accessory = acc
      saveSettings()
      playMeowSound()
      const item = ACCESSORY_CATALOG.find(a => a.id === acc)
      updateSpeechMessage(acc === 'none' ? 'Mochi tampil natural! 🐾' : `Mochi sekarang pakai ${item?.name || acc}! ✨😻`)
    }
  }

  // Keyboard handler for reactive Bongo Typing & typing milestone treats
  function handleKeyDown(e: KeyboardEvent) {
    if (!settings.value.enabled) return
    if (['Control', 'Shift', 'Alt', 'Meta', 'CapsLock', 'Tab'].includes(e.key)) return

    stats.value.keystrokes += 1
    if (stats.value.keystrokes % 25 === 0) {
      saveStats()
    }

    // Award bonus treat every 150 keystrokes of active writing
    if (stats.value.keystrokes % 150 === 0) {
      addFishTreats(1, 'Bonus ngetik rajin')
    }

    lastKeyTimestamp.value = Date.now()

    if (!isTyping.value) {
      isTyping.value = true
      if (Math.random() < 0.35) {
        playPawTapSound()
      }
      if (!isPetted.value && !isEating.value) {
        updateSpeechMessage()
      }
    } else if (Math.random() < 0.2) {
      playPawTapSound()
    }

    if (typingTimeout) clearTimeout(typingTimeout)
    typingTimeout = setTimeout(() => {
      isTyping.value = false
      if (!isPetted.value && !isEating.value) {
        updateSpeechMessage()
      }
    }, 650)
  }

  function toggleCompanion() {
    settings.value.enabled = !settings.value.enabled
    saveSettings()
  }

  function toggleSound() {
    settings.value.soundEnabled = !settings.value.soundEnabled
    saveSettings()
    if (settings.value.soundEnabled) {
      playMeowSound()
    }
  }

  function toggleMinimize() {
    settings.value.isMinimized = !settings.value.isMinimized
    saveSettings()
  }

  function setTheme(t: CatTheme) {
    settings.value.theme = t
    saveSettings()
  }

  function setName(n: string) {
    settings.value.name = n.trim() || 'Mochi'
    saveSettings()
  }

  function toggleRoaming() {
    settings.value.isRoaming = !settings.value.isRoaming
    saveSettings()
    if (!settings.value.isRoaming) {
      isWalking.value = false
    }
  }

  function setPosition(pos: { x: number; y: number } | null) {
    settings.value.position = pos
    saveSettings()
  }

  // Only attach watchers, keydown listener, and idle message cycle when mounted in a component,
  // and guard against duplicate registrations across multiple callers / store invocations.
  if (getCurrentInstance()) {
    onMounted(() => {
      mountedConsumers += 1
      if (globalListenersAttached) return
      globalListenersAttached = true

      watch(mood, (newMood, oldMood) => {
        if (newMood !== oldMood) {
          updateSpeechMessage()
        }
      })

      watch(() => focusStore.remainingSeconds, (rem) => {
        if (rem === 0 && focusStore.elapsedSeconds > 0) {
          updateSpeechMessage('Session finished! You did fantastic! 🎉')
          playMeowSound()
        }
      })

      if (typeof window !== 'undefined') {
        window.addEventListener('keydown', handleKeyDown, { passive: true })
      }
      messageCycleTimeout = setInterval(() => {
        if (settings.value.enabled && document.visibilityState === 'visible' && !isTyping.value && !isPetted.value && !isEating.value) {
          updateSpeechMessage()
        }
      }, 45000)
    })

    onUnmounted(() => {
      mountedConsumers = Math.max(0, mountedConsumers - 1)
      if (mountedConsumers > 0) return
      globalListenersAttached = false

      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', handleKeyDown)
      }
      if (typingTimeout) clearTimeout(typingTimeout)
      if (pettedTimeout) clearTimeout(pettedTimeout)
      if (eatingTimeout) clearTimeout(eatingTimeout)
      if (messageCycleTimeout) {
        clearInterval(messageCycleTimeout)
        messageCycleTimeout = null
      }
    })
  }

  return {
    settings,
    stats,
    mood,
    isPetted,
    isEating,
    isTyping,
    isHeld,
    isWalking,
    walkingDirection,
    speechMessage,
    hearts,
    floatingRewards,
    accessoryCatalog: ACCESSORY_CATALOG,
    petCat,
    feedCat,
    addFishTreats,
    setAccessory,
    toggleCompanion,
    toggleSound,
    toggleMinimize,
    toggleRoaming,
    setPosition,
    setTheme,
    setName,
    playMeowSound,
    updateSpeechMessage
  }
}
