<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useFocusStore } from '~/stores/useFocusStore'

interface Mote {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  alpha: number
  phase: number
  tone: 'copper' | 'amber' | 'aurora'
}

const canvasRef = ref<HTMLCanvasElement | null>(null)
const focusStore = useFocusStore()
const { isDark } = useColorMode()

let rafId: number | null = null
let motes: Mote[] = []
let width = 0
let height = 0
let lastFrameAt = 0
let isPaused = false
const FRAME_INTERVAL_MS = 1000 / 30 // 30fps cap for ultra-low GPU/battery cost

function seedMotes(w: number, h: number) {
  const count = w < 640 ? 14 : 22
  const tones: Mote['tone'][] = ['copper', 'copper', 'amber', 'aurora']
  motes = Array.from({ length: count }, (_, idx) => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.18,
    vy: -0.06 - Math.random() * 0.16,
    r: 1.1 + Math.random() * 1.8,
    alpha: 0.14 + Math.random() * 0.24,
    phase: Math.random() * Math.PI * 2,
    tone: tones[idx % tones.length]
  }))
}

function resizeCanvas() {
  const canvas = canvasRef.value
  if (!canvas || typeof window === 'undefined') return
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  width = window.innerWidth
  height = window.innerHeight
  canvas.width = Math.floor(width * dpr)
  canvas.height = Math.floor(height * dpr)
  const ctx = canvas.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (motes.length === 0) {
    seedMotes(width, height)
  }
}

function getToneRgb(tone: Mote['tone'], dark: boolean, focusing: boolean): string {
  if (!dark) {
    if (tone === 'aurora') return '4, 120, 87'
    return '0, 36, 70'
  }
  if (tone === 'aurora') return focusing ? '0, 255, 157' : '110, 231, 183'
  if (tone === 'amber') return '255, 154, 90'
  return '212, 165, 116'
}

function drawFrame(now: number) {
  if (isPaused) {
    rafId = null
    return
  }
  rafId = window.requestAnimationFrame(drawFrame)

  if (now - lastFrameAt < FRAME_INTERVAL_MS) return
  lastFrameAt = now

  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return

  ctx.clearRect(0, 0, width, height)

  const dark = isDark.value
  const focusing = focusStore.isRunning
  const speedScale = focusing ? 1.35 : 0.9
  const opacityScale = dark ? (focusing ? 1.15 : 0.85) : 0.35

  for (let i = 0; i < motes.length; i++) {
    const m = motes[i]
    m.x += m.vx * speedScale
    m.y += m.vy * speedScale
    m.phase += 0.025

    if (m.y < -12) {
      m.y = height + 12
      m.x = Math.random() * width
    }
    if (m.x < -12) m.x = width + 12
    else if (m.x > width + 12) m.x = -12

    const pulse = 0.65 + 0.35 * Math.sin(m.phase)
    const a = Math.min(0.6, m.alpha * pulse * opacityScale)
    const rgb = getToneRgb(m.tone, dark, focusing)

    ctx.beginPath()
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`
    ctx.fill()
  }
}

function startLoop() {
  if (rafId !== null || isPaused) return
  lastFrameAt = 0
  rafId = window.requestAnimationFrame(drawFrame)
}

function stopLoop() {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    isPaused = true
    stopLoop()
  } else {
    isPaused = false
    startLoop()
  }
}

onMounted(() => {
  if (typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

  resizeCanvas()
  window.addEventListener('resize', resizeCanvas, { passive: true })
  document.addEventListener('visibilitychange', handleVisibilityChange)
  startLoop()
})

onUnmounted(() => {
  stopLoop()
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', resizeCanvas)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
})
</script>

<template>
  <canvas
    ref="canvasRef"
    aria-hidden="true"
    class="fixed inset-0 w-full h-full pointer-events-none z-0"
  />
</template>
